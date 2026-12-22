import Toybox.Application;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Time;

// The workout in progress. Same shape as the web app's Workout, kept in
// Application.Storage ("active") and mirrored to users/{uid}/state/active so
// the phone shows it live. Finished workouts wait in "outbox" until saved.
class Session {
    var w = null;          // Dictionary or null
    var ei = 0;            // current exercise index
    var si = 0;            // current set index
    var recorder;
    var lastResult = "";   // short status for the screen

    private var _api;
    private var _dirty = false;
    private var _pushing = false;
    private var _again = false;
    private var _synced = false; // the server has seen this workout at least once
    private var _pullCb = null;
    private var _payloadCb = null;
    private var _outboxBusy = false;
    private var _routineWrite = null;
    private var _auto = false;           // saving after inactivity

    function initialize(api) {
        _api = api;
        recorder = new Recorder();
        w = Application.Storage.getValue("active");
        var p = Application.Storage.getValue("ptr");
        if (p != null) {
            ei = p[0];
            si = p[1];
            _synced = p.size() > 2 ? p[2] : false;
        }
        _dirty = Application.Storage.getValue("dirty") == true;
        clampPtr();
        // Reopened in the middle of a workout: keep recording heart rate and time.
        if (w != null) {
            recorder.start(w["name"]);
        }
    }

    // ---- Time and ids ------------------------------------------------------

    static function nowMs() {
        return Time.now().value().toLong() * 1000l;
    }

    static function newId(len) {
        var chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        var s = "";
        for (var i = 0; i < len; i++) {
            var n = Math.rand() % chars.length();
            if (n < 0) {
                n = -n;
            }
            s += chars.substring(n, n + 1);
        }
        return s;
    }

    // ---- Payload (routines from the web app) -----------------------------------

    // Kept in memory: reading it from storage every time made menus slow.
    private var _payload = null;
    private var _lib = null;

    function payload() {
        if (_payload == null && Demo.ON) {
            _payload = Demo.payload();
        }
        if (_payload == null) {
            _payload = Application.Storage.getValue("payload");
        }
        return _payload;
    }

    private function savePayload(p) {
        _payload = p;
        Application.Storage.setValue("payload", p);
    }

    function routines() {
        var p = payload();
        return p == null || p["routines"] == null ? [] : p["routines"];
    }

    // cb.invoke(ok)
    function fetchPayload(cb) {
        _payloadCb = cb;
        _api.getDoc(Api.userPath("state/watch"), method(:onPayload));
    }

    function onPayload(code, data) {
        var ok = code == 200 && data instanceof Dictionary;
        if (ok) {
            savePayload(Fs.decFields(data["fields"]));
        }
        if (_payloadCb != null) {
            _payloadCb.invoke(ok);
        }
    }

    // ---- Exercise library (for replace / add) --------------------------------------
    // users/{uid}/state/watchlib: {groups: {Chest: "id|Name|drawing|prev|best;..."}}

    function fetchLib() {
        _api.getDoc(Api.userPath("state/watchlib"), method(:onLib));
    }

    function onLib(code, data) {
        if (code == 200 && data instanceof Dictionary) {
            var f = Fs.decFields(data["fields"]);
            if (f["groups"] != null) {
                _lib = f["groups"];
                Application.Storage.setValue("lib", _lib);
            }
        }
    }

    function lib() {
        if (_lib == null && Demo.ON) {
            _lib = Demo.lib();
        }
        if (_lib == null) {
            _lib = Application.Storage.getValue("lib");
        }
        return _lib == null ? {} : _lib;
    }

    static function split(str, sep) {
        var out = [];
        if (str == null) {
            return out;
        }
        var rest = str;
        while (true) {
            var i = rest.find(sep);
            if (i == null) {
                out.add(rest);
                return out;
            }
            out.add(rest.substring(0, i));
            rest = rest.substring(i + sep.length(), rest.length());
        }
        return out;
    }

    function groupNames() {
        return lib().keys();
    }

    // [[id, name, drawing, prev, best], ...]
    function groupEntries(g) {
        var out = [];
        var list = split(lib()[g], ";");
        for (var i = 0; i < list.size(); i++) {
            if (list[i].length() > 0) {
                out.add(split(list[i], "|"));
            }
        }
        return out;
    }

    function libEntry(id) {
        if (id == null) {
            return null;
        }
        var l = lib();
        var keys = l.keys();
        var key = id + "|";
        for (var k = 0; k < keys.size(); k++) {
            var str = ";" + l[keys[k]];
            var i = str.find(";" + key);
            if (i != null) {
                var rest = str.substring(i + 1, str.length());
                var j = rest.find(";");
                var e = split(j == null ? rest : rest.substring(0, j), "|");
                e.add(keys[k]);
                return e; // [id, name, drawing, prev, best, (prev, best at Salmaniya,) group]
            }
        }
        return null;
    }

    // This exercise's entry from the routine being done, else from a routine at
    // the same gym (or any routine, if the exercise is shared between both gyms).
    private function routineEx(id) {
        var rs = routines();
        var rid = w == null ? null : w["routineId"];
        var gym = w == null ? null : w["gym"];
        if (sharedOn(id)) {
            gym = null;
        }
        var fallback = null;
        for (var i = 0; i < rs.size(); i++) {
            var r = rs[i];
            var ex = r["ex"];
            for (var j = 0; j < ex.size(); j++) {
                if (ex[j]["e"].equals(id)) {
                    // A routine in both gyms comes once per gym: take this gym's copy.
                    if (rid != null && r["id"] != null && r["id"].equals(rid)
                        && (w["gym"] == null || r["g"] == null || r["g"].equals(w["gym"]))) {
                        return ex[j];
                    }
                    if (fallback == null && (gym == null || r["g"] == null || r["g"].equals(gym))) {
                        fallback = ex[j];
                    }
                }
            }
        }
        return fallback;
    }

    // Next-weight hint text for an exercise, or null.
    function tipFor(id) {
        var r = routineEx(id);
        if (r != null && r["t"] instanceof String && (r["t"] as String).length() > 0) {
            return r["t"];
        }
        return null;
    }

    function drawingFor(id) {
        var e = libEntry(id);
        return e == null || e.size() < 3 || e[2].length() == 0 ? null : e[2];
    }

    // Library entry field at this workout's gym: i = 3 last time, 4 records.
    // Exercises kept per gym carry Salmaniya's pair in fields 5 and 6
    // (libEntry adds the muscle group last, so those entries have 8 items).
    private function libAt(e, i) {
        if (e == null) {
            return "";
        }
        if (e.size() >= 8 && w != null && w["gym"] != null && w["gym"].equals("salmaniya")) {
            return e[i + 2];
        }
        return e.size() > i + 1 ? e[i] : "";
    }

    // Last time's sets as text "80x6,80x6".
    private function prevText(id) {
        var r = routineEx(id);
        if (r != null && r["p"] != null) {
            return r["p"];
        }
        return libAt(libEntry(id), 3);
    }

    // [kg or null, reps or null] for set number idx last time, or null.
    function previousFor(id, idx) {
        var sets = split(prevText(id), ",");
        if (sets.size() == 0 || sets[0].length() == 0) {
            return null;
        }
        var s = sets[idx < sets.size() ? idx : sets.size() - 1];
        var parts = split(s, "x");
        if (parts.size() < 2) {
            return null;
        }
        return [parts[0].length() == 0 ? null : parts[0].toFloat(), parts[1].length() == 0 ? null : parts[1].toNumber()];
    }

    // Suggested swaps: [[id, name, drawing], ...]
    function altsFor(id) {
        var out = [];
        var r = routineEx(id);
        var ids = r != null && r["a"] != null ? split(r["a"], ",") : [];
        for (var i = 0; i < ids.size(); i++) {
            var e = libEntry(ids[i]);
            if (e != null) {
                out.add(e);
            }
        }
        if (out.size() == 0) {
            var mine = libEntry(id);
            if (mine != null) {
                var g = groupEntries(mine[mine.size() - 1]);
                for (var i = 0; i < g.size() && out.size() < 6; i++) {
                    if (!g[i][0].equals(id)) {
                        out.add(g[i]);
                    }
                }
            }
        }
        return out;
    }

    // ---- Left / right ------------------------------------------------------------
    // Exercises done one side at a time: each set is a Left then a Right.
    // "Sets" count pairs, so 3 sets = 3 left + 3 right.

    static function isSide(x, side) {
        return x != null && x["side"] != null && x["side"].equals(side);
    }

    // Marked "left and right separately" on the phone.
    function sidesOn(id) {
        return inList("sides", id);
    }

    // Ticked "shared between both gyms": one history at either gym.
    function sharedOn(id) {
        return inList("shared", id);
    }

    private function inList(key, id) {
        var p = payload();
        if (p == null || !(p[key] instanceof String)) {
            return false;
        }
        var list = split(p[key], ",");
        for (var i = 0; i < list.size(); i++) {
            if (list[i].equals(id)) {
                return true;
            }
        }
        return false;
    }

    // ---- Gyms ----------------------------------------------------------------------
    // "sitra" or "salmaniya". Opens on the gym picked last, on the phone or here.

    static function gymName(g) {
        return g != null && g.equals("salmaniya") ? "Salmaniya" : "Sitra";
    }

    static function otherGym(g) {
        return g != null && g.equals("salmaniya") ? "sitra" : "salmaniya";
    }

    function curGym() {
        var p = payload();
        var g = p == null || p["gym"] == null ? "sitra" : p["gym"];
        var at = p == null || p["gymAt"] == null ? 0l : p["gymAt"].toLong();
        var mine = Application.Storage.getValue("gym");
        var mineAt = Application.Storage.getValue("gymAt");
        if (mine != null && mineAt != null && mineAt.toLong() > at) {
            return mine;
        }
        return g;
    }

    function pickGym(g) {
        Application.Storage.setValue("gym", g);
        Application.Storage.setValue("gymAt", nowMs());
    }

    // Routine numbers in the payload, for this gym's routines only.
    function routinesAt(g) {
        var out = [];
        var rs = routines();
        for (var i = 0; i < rs.size(); i++) {
            var rg = rs[i]["g"];
            if (rg == null) {
                // Older copy from the phone: tell by the name.
                var n = rs[i]["name"] == null ? "" : rs[i]["name"].toString();
                rg = n.find("Salmaniya") != null || n.find("salmaniya") != null ? "salmaniya" : "sitra";
            }
            if (rg.equals(g)) {
                out.add(i);
            }
        }
        return out;
    }

    // Every set without a side becomes a Left and a Right with the same numbers.
    // The sets already alternate: 1st left, 2nd right, 3rd left... (warm-ups have
    // no side). A last left without its right gets one added.
    private function expandSides(e) {
        var sets = e["sets"];
        var k = 0;
        var last = null;
        for (var j = 0; j < sets.size(); j++) {
            var x = sets[j];
            if (x["kind"] != null && x["kind"].equals("warmup")) {
                x["side"] = null;
                continue;
            }
            x["side"] = k % 2 == 0 ? "L" : "R";
            last = x;
            k += 1;
        }
        if (k % 2 == 1 && last != null) {
            sets.add({"id" => newId(8), "kind" => last["kind"], "kg" => last["kg"], "reps" => last["reps"], "rpe" => null, "done" => false, "side" => "R"});
        }
        e["sides"] = true;
    }

    // Pair number (from 0) of each set: a Right joins the Left just before it.
    static function pairIndexes(sets) {
        var out = [];
        var k = -1;
        var open = false;
        for (var j = 0; j < sets.size(); j++) {
            if (isSide(sets[j], "R") && open) {
                out.add(k);
                open = false;
            } else {
                k += 1;
                out.add(k);
                open = isSide(sets[j], "L");
            }
        }
        return out;
    }

    static function pairCount(sets) {
        var ix = pairIndexes(sets);
        return ix.size() == 0 ? 0 : ix[ix.size() - 1] + 1;
    }

    // Pair number of set idx in the current exercise (= set index when there are no sides).
    function pairOf(idx) {
        var e = curEx();
        if (e == null) {
            return idx;
        }
        var ix = pairIndexes(e["sets"]);
        return idx < ix.size() ? ix[idx] : idx;
    }

    // "L", "R" or null for the current set.
    function curSide() {
        var x = curSet();
        return x == null ? null : x["side"];
    }

    private function newSetFor(id, idx, kind) {
        var p = previousFor(id, idx);
        return {
            "id" => newId(8),
            "kind" => kind,
            "kg" => p == null ? null : p[0],
            "reps" => p == null ? null : p[1],
            "rpe" => null,
            "done" => false
        };
    }

    function replaceExercise(i, id, name) {
        var exs = exercises();
        if (i < 0 || i >= exs.size()) {
            return;
        }
        var e = exs[i];
        e["exerciseId"] = id;
        e["name"] = name;
        if (sidesOn(id) && e["sides"] != true) {
            expandSides(e);
        }
        var sets = e["sets"];
        for (var j = 0; j < sets.size(); j++) {
            if (sets[j]["done"] != true) {
                var n = newSetFor(id, j, sets[j]["kind"]);
                sets[j]["kg"] = n["kg"];
                sets[j]["reps"] = n["reps"];
            }
        }
        ei = i;
        si = firstOpen(e);
        changed();
    }

    function addExercise(id, name) {
        if (w == null) {
            return;
        }
        var sets = [];
        var count = sidesOn(id) ? 4 : 3; // left/right: 2 pairs
        for (var j = 0; j < count; j++) {
            sets.add(newSetFor(id, j, "normal"));
        }
        var rest = curEx() == null ? 90 : curEx()["restSeconds"];
        w["exercises"].add({
            "id" => newId(8),
            "exerciseId" => id,
            "name" => name,
            "note" => "",
            "restSeconds" => rest,
            "sets" => sets
        });
        if (sidesOn(id)) {
            expandSides(w["exercises"][w["exercises"].size() - 1]);
        }
        ei = w["exercises"].size() - 1;
        si = 0;
        changed();
    }

    function removeExercise(i) {
        var exs = exercises();
        if (i < 0 || i >= exs.size()) {
            return;
        }
        var out = [];
        for (var k = 0; k < exs.size(); k++) {
            if (k != i) {
                out.add(exs[k]);
            }
        }
        markRemoved(exs[i]["id"]);
        w["exercises"] = out;
        if (ei > i) {
            ei -= 1;
        }
        clampPtr();
        changed();
    }

    // Live change while dragging; saved with commitEdit().
    function previewValue(isKg, v) {
        var s = curSet();
        if (s != null) {
            s[isKg ? "kg" : "reps"] = v;
        }
    }

    function commitEdit() {
        changed();
    }

    // ---- Starting ----------------------------------------------------------------

    function startRoutine(r) {
        // Set the workout up first, so "last time" is read at this gym.
        w = {
            "name" => r["name"],
            "startedAt" => nowMs(),
            "notes" => "",
            "source" => "watch",
            "routineId" => r["id"],
            "exercises" => []
        };
        if (r["g"] != null) {
            w["gym"] = r["g"];
        }
        var exs = [];
        var list = r["ex"];
        for (var i = 0; i < list.size(); i++) {
            var e = list[i];
            var sets = [];
            for (var j = 0; j < e["s"].size(); j++) {
                var s = e["s"][j];
                sets.add({
                    "id" => newId(8),
                    "kind" => s["k"] == null ? "normal" : s["k"],
                    "kg" => Fs.num(s["w"]),
                    "reps" => s["r"],
                    "rpe" => null,
                    "done" => false
                });
            }
            exs.add({
                "id" => newId(8),
                "exerciseId" => e["e"],
                "name" => e["n"],
                "note" => "",
                "restSeconds" => e["r"] == null ? 0 : e["r"],
                "sets" => sets
            });
            if (sidesOn(e["e"])) {
                expandSides(exs[exs.size() - 1]);
            }
            prefillFromLast(exs[exs.size() - 1]);
        }
        w["exercises"] = exs;
        if (r["g"] != null) {
            pickGym(r["g"]);
        }
        ei = 0;
        si = 0;
        _synced = false;
        recorder.start(w["name"]);
        changed();
    }

    // Fills kg and reps with what was done last time for this exercise (at this
    // gym, or at either gym when shared), set by set. Sets with no last time keep
    // the routine's numbers.
    private function prefillFromLast(e) {
        var sets = e["sets"];
        for (var j = 0; j < sets.size(); j++) {
            var p = previousFor(e["exerciseId"], j);
            if (p == null) {
                continue;
            }
            if (p[0] != null) {
                sets[j]["kg"] = p[0];
            }
            if (p[1] != null) {
                sets[j]["reps"] = p[1];
            }
        }
    }

    // Takes over a workout that was started on the phone.
    function adopt(remote) {
        w = remote;
        ei = 0;
        si = 0;
        _synced = true;
        // Jump to the first set that isn't done yet.
        var exs = w["exercises"];
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] != true) {
                    ei = i;
                    si = j;
                    i = exs.size();
                    break;
                }
            }
        }
        recorder.start(w["name"]);
        persist();
    }

    // ---- Reading the current position ------------------------------------------

    function exercises() {
        return w == null ? [] : w["exercises"];
    }

    function curEx() {
        var exs = exercises();
        return ei < exs.size() ? exs[ei] : null;
    }

    function curSet() {
        var e = curEx();
        return e != null && si < e["sets"].size() ? e["sets"][si] : null;
    }

    function setNumberLabel() {
        var e = curEx();
        if (e == null) {
            return "";
        }
        var s = e["sets"][si];
        if (s["kind"].equals("warmup")) {
            return "Warm-up";
        }
        var n = 0;
        var total = 0;
        for (var j = 0; j < e["sets"].size(); j++) {
            // A Right side belongs to the Left before it: count the pair once.
            if (!e["sets"][j]["kind"].equals("warmup") && !isSide(e["sets"][j], "R")) {
                total += 1;
                if (j <= si) {
                    n += 1;
                }
            }
        }
        var label = "Set " + n + " of " + total;
        if (s["kind"].equals("drop")) {
            label += " - Drop";
        } else if (s["kind"].equals("failure")) {
            label += " - Failure";
        }
        return label;
    }

    // "Set 2/3", "Warm-up", "Drop 3/3"
    function setShortLabel() {
        var e = curEx();
        if (e == null || si >= e["sets"].size()) {
            return "";
        }
        var s = e["sets"][si];
        if (s["kind"].equals("warmup")) {
            return "Warm-up";
        }
        var n = 0;
        var total = 0;
        for (var j = 0; j < e["sets"].size(); j++) {
            if (!e["sets"][j]["kind"].equals("warmup")) {
                total += 1;
                if (j <= si) {
                    n += 1;
                }
            }
        }
        var pre = s["kind"].equals("drop") ? "Drop " : (s["kind"].equals("failure") ? "Failure " : "Set ");
        return pre + n + "/" + total;
    }

    function doneCount() {
        var n = 0;
        var exs = exercises();
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] == true) {
                    n += 1;
                }
            }
        }
        return n;
    }

    function volume() {
        var v = 0.0;
        var exs = exercises();
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                var s = sets[j];
                if (s["done"] == true && s["kg"] != null && s["reps"] != null) {
                    v += s["kg"].toFloat() * s["reps"];
                }
            }
        }
        return v;
    }

    function elapsedSec() {
        if (w == null) {
            return 0;
        }
        return ((nowMs() - w["startedAt"].toLong()) / 1000l).toNumber();
    }

    // ---- Moving around -------------------------------------------------------------

    function clampPtr() {
        var exs = exercises();
        if (ei >= exs.size()) {
            ei = exs.size() == 0 ? 0 : exs.size() - 1;
        }
        if (ei < 0) {
            ei = 0;
        }
        var e = curEx();
        var n = e == null ? 0 : e["sets"].size();
        if (si >= n) {
            si = n == 0 ? 0 : n - 1;
        }
        if (si < 0) {
            si = 0;
        }
    }

    function nextSet() {
        var e = curEx();
        if (e == null) {
            return;
        }
        if (si < e["sets"].size() - 1) {
            si += 1;
        } else if (ei < exercises().size() - 1) {
            ei += 1;
            si = 0;
        }
        savePtr();
    }

    function prevSet() {
        if (si > 0) {
            si -= 1;
        } else if (ei > 0) {
            ei -= 1;
            si = curEx()["sets"].size() - 1;
            // Going back: you've seen this exercise already, so no name screen.
            if (curEx() != null) {
                getApp().introShown = curEx()["id"];
            }
        }
        clampPtr();
        savePtr();
    }

    function nextExercise() {
        if (ei < exercises().size() - 1) {
            ei += 1;
            si = firstOpen(curEx());
        }
        savePtr();
    }

    function prevExercise() {
        if (ei > 0) {
            ei -= 1;
            si = firstOpen(curEx());
            getApp().introShown = curEx()["id"];
        }
        savePtr();
    }

    function goToExercise(i) {
        if (i >= 0 && i < exercises().size()) {
            ei = i;
            si = firstOpen(curEx());
            savePtr();
        }
    }

    function firstOpen(e) {
        var sets = e["sets"];
        for (var j = 0; j < sets.size(); j++) {
            if (sets[j]["done"] != true) {
                return j;
            }
        }
        return 0;
    }

    // After a set is done, go to the next set that isn't done: first later
    // sets, then any skipped earlier ones.
    private function advance() {
        var exs = exercises();
        for (var i = ei; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = (i == ei ? si + 1 : 0); j < sets.size(); j++) {
                if (sets[j]["done"] != true) {
                    ei = i;
                    si = j;
                    return;
                }
            }
        }
        for (var i = 0; i <= ei && i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] != true) {
                    ei = i;
                    si = j;
                    return;
                }
            }
        }
    }

    function allDone() {
        var exs = exercises();
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] != true) {
                    return false;
                }
            }
        }
        return true;
    }

    // ---- Changing sets ---------------------------------------------------------------

    // Marks the current set done. Returns the records it beat (Array of Strings).
    function completeSet() {
        var e = curEx();
        var s = curSet();
        if (s == null) {
            return [];
        }
        var prs = [];
        if (s["done"] != true) {
            prs = checkRecords(e, s);
            s["done"] = true;
            w["lastSetAt"] = nowMs();
            w["aliveAt"] = w["lastSetAt"];
            if (prs.size() > 0) {
                s["prs"] = prs;
            }
            recorder.lap(s["kg"], s["reps"]);
            advance();
        } else {
            s["done"] = false;
            s.remove("prs");
        }
        changed();
        return prs;
    }

    // Hevy's live record rules (same as the phone app): only what the set beats on
    // its own; session totals show on the finished workout. Weight & reps exercises:
    // Heaviest Weight, Best 1RM, Best Set Volume. Bodyweight exercises: Most Reps
    // (unweighted sets), Heaviest Weight and Best Set Volume (sets with added weight).
    // Bests are [kg, 1RM, set volume, session volume, reps, session reps, bodyweight flag].
    private function checkRecords(e, s) {
        var out = [];
        if (s["kind"].equals("warmup") || s["reps"] == null || s["reps"] == 0) {
            return out;
        }
        var kg = s["kg"] == null ? 0.0 : s["kg"].toFloat();
        var reps = s["reps"];
        var b = bestsFor(e["exerciseId"]);
        var bw = b[6] > 0;
        // Fold in the sets already done today.
        var sets = e["sets"];
        for (var j = 0; j < sets.size(); j++) {
            var x = sets[j];
            if (x == s || x["done"] != true || x["reps"] == null || x["reps"] == 0 || x["kind"].equals("warmup")) {
                continue;
            }
            var xk = x["kg"] == null ? 0.0 : x["kg"].toFloat();
            if (xk > 0) {
                b[0] = max(b[0], xk);
                b[1] = max(b[1], orm(xk, x["reps"]));
                b[2] = max(b[2], xk * x["reps"]);
            } else {
                b[4] = max(b[4], x["reps"].toFloat());
            }
        }
        if (kg > 0) {
            if (b[0] > 0 && kg > b[0]) {
                out.add("Heaviest Weight");
            }
            if (!bw && b[1] > 0 && orm(kg, reps) > b[1] + 0.01) {
                out.add("Best 1RM");
            }
            if (b[2] > 0 && kg * reps > b[2]) {
                out.add("Best Set Volume");
            }
        } else if (bw) {
            if (b[4] > 0 && reps > b[4]) {
                out.add("Most Reps");
            }
        }
        return out;
    }

    // Always returns a fresh 7-value array (zeros = nothing logged yet).
    private function bestsFor(exerciseId) {
        var re = routineEx(exerciseId);
        if (re != null && re["b"] != null) {
            return padBest(re["b"]);
        }
        var lb = libAt(libEntry(exerciseId), 4);
        if (lb.length() > 0) {
            return padBest(split(lb, "/"));
        }
        return [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    }

    private static function padBest(src) {
        var out = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        for (var i = 0; i < src.size() && i < 7; i++) {
            out[i] = src[i] == null ? 0.0 : src[i].toFloat();
        }
        return out;
    }

    static function orm(kg, reps) {
        return reps <= 1 ? kg : kg * (1 + reps / 30.0);
    }

    private static function max(a, b) {
        return a > b ? a : b;
    }

    function setKg(v) {
        var s = curSet();
        if (s != null) {
            s["kg"] = v;
            changed();
        }
    }

    function setReps(v) {
        var s = curSet();
        if (s != null) {
            s["reps"] = v;
            changed();
        }
    }

    function addSet() {
        var e = curEx();
        if (e == null) {
            return;
        }
        var last = e["sets"].size() > 0 ? e["sets"][e["sets"].size() - 1] : null;
        var two = e["sides"] == true;
        e["sets"].add({
            "id" => newId(8),
            "kind" => "normal",
            "kg" => last == null ? null : last["kg"],
            "reps" => last == null ? null : last["reps"],
            "rpe" => null,
            "done" => false
        });
        si = e["sets"].size() - 1;
        if (two) {
            // Left/right: add the whole pair, starting on the left.
            e["sets"][si]["side"] = "L";
            e["sets"].add({
                "id" => newId(8),
                "kind" => "normal",
                "kg" => last == null ? null : last["kg"],
                "reps" => last == null ? null : last["reps"],
                "rpe" => null,
                "done" => false,
                "side" => "R"
            });
        }
        changed();
    }

    function removeSet() {
        var e = curEx();
        if (e == null || e["sets"].size() <= 1) {
            return;
        }
        var sets = e["sets"];
        // Left/right: remove the whole pair.
        var ix = pairIndexes(sets);
        var pair = ix[si];
        var two = sets[si]["side"] != null;
        var out = [];
        for (var j = 0; j < sets.size(); j++) {
            if (two ? ix[j] != pair : j != si) {
                out.add(sets[j]);
            }
        }
        if (out.size() == 0) {
            return;
        }
        for (var j = 0; j < sets.size(); j++) {
            if (two ? ix[j] == pair : j == si) {
                markRemoved(sets[j]["id"]);
            }
        }
        e["sets"] = out;
        clampPtr();
        changed();
    }


    // ---- Merging the phone's copy -------------------------------------------------
    // Phone and watch can both edit the same workout. Instead of one copy replacing
    // the other, exercises and sets are joined by id: anything added on either side
    // is kept, a ticked set beats an unticked one, removed ids stay removed, and for
    // everything else the copy changed last wins.

    static function sameWorkout(a, b) {
        return a != null && b != null && ms(a["startedAt"]) == ms(b["startedAt"]);
    }

    function markRemoved(id) {
        if (w == null || id == null) {
            return;
        }
        var r = w["removed"];
        if (!(r instanceof Array)) {
            r = [];
        }
        if (!hasStr(r, id)) {
            r.add(id);
        }
        w["removed"] = r;
    }

    static function hasStr(list, v) {
        if (v == null) {
            return false;
        }
        for (var i = 0; i < list.size(); i++) {
            if (list[i] != null && list[i].equals(v)) {
                return true;
            }
        }
        return false;
    }

    static function byId(list, id) {
        if (id == null) {
            return null;
        }
        for (var i = 0; i < list.size(); i++) {
            if (list[i] instanceof Dictionary && list[i]["id"] != null && list[i]["id"].equals(id)) {
                return list[i];
            }
        }
        return null;
    }

    private static function listOf(d, key) {
        return d != null && d[key] instanceof Array ? d[key] : [];
    }

    // Local order first, then whatever only the other copy has.
    private static function joinById(ls, rs, removed, remoteNewer, isSet) {
        var out = [];
        for (var i = 0; i < ls.size(); i++) {
            var l = ls[i];
            if (hasStr(removed, l["id"])) {
                continue;
            }
            var r = byId(rs, l["id"]);
            if (r == null) {
                out.add(l);
            } else if (isSet) {
                if (r["done"] == true && l["done"] != true) {
                    out.add(r);
                } else if (l["done"] == true && r["done"] != true) {
                    out.add(l);
                } else {
                    out.add(remoteNewer ? r : l);
                }
            } else {
                var e = remoteNewer ? r : l;
                e["sets"] = joinById(listOf(l, "sets"), listOf(r, "sets"), removed, remoteNewer, true);
                out.add(e);
            }
        }
        for (var j = 0; j < rs.size(); j++) {
            var x = rs[j];
            if (x instanceof Dictionary && byId(ls, x["id"]) == null && !hasStr(removed, x["id"])) {
                out.add(x);
            }
        }
        return out;
    }

    static function merge(local, remote) {
        var remoteNewer = ms(remote["updatedAt"]) > ms(local["updatedAt"]);
        var removed = [];
        var lists = [listOf(local, "removed"), listOf(remote, "removed")];
        for (var k = 0; k < 2; k++) {
            for (var i = 0; i < lists[k].size(); i++) {
                if (!hasStr(removed, lists[k][i])) {
                    removed.add(lists[k][i]);
                }
            }
        }
        var exs = joinById(listOf(local, "exercises"), listOf(remote, "exercises"), removed, remoteNewer, false);
        var out = remoteNewer ? remote : local;
        var other = remoteNewer ? local : remote;
        out["exercises"] = exs;
        out["removed"] = removed;
        var keys = ["updatedAt", "lastSetAt", "aliveAt"];
        for (var k = 0; k < keys.size(); k++) {
            if (ms(other[keys[k]]) > ms(out[keys[k]])) {
                out[keys[k]] = other[keys[k]];
            }
        }
        return out;
    }

    // ---- Saving and syncing ------------------------------------------------------------

    function changed() {
        if (w != null) {
            w["updatedAt"] = nowMs();
        }
        _dirty = true;
        persist();
        push();
    }

    private function persist() {
        Application.Storage.setValue("active", w);
        savePtr();
        Application.Storage.setValue("dirty", _dirty);
    }

    private function savePtr() {
        Application.Storage.setValue("ptr", [ei, si, _synced]);
    }

    function isDirty() {
        return _dirty;
    }

    function push() {
        if (w == null) {
            return;
        }
        if (_pushing) {
            _again = true;
            return;
        }
        _pushing = true;
        _again = false;
        // Read the phone's copy first and merge it in, so edits made on the
        // phone since the last check are never overwritten.
        _api.getDoc(Api.userPath("state/active"), method(:onPushRead));
    }

    function onPushRead(code, data) {
        if (w == null) {
            _pushing = false;
            return;
        }
        if (code != 200 && code != 404) {
            onPushed(code, null);  // couldn't check the phone's copy: try again later
            return;
        }
        if (code == 404 && _synced) {
            // Finished on the phone while this watch still had unsent sets:
            // add them to the saved workout instead of reopening it.
            _pushing = false;
            _again = false;
            var rest = closedCopy(w);
            recorder.save();
            if (rest != null) {
                addToOutbox({"id" => savedId(rest), "w" => rest});
            }
            clearLocal();
            flushOutbox();
            return;
        }
        var old = null;
        if (code == 200 && data instanceof Dictionary) {
            var remote = Fs.decFields(data["fields"]);
            if (sameWorkout(w, remote)) {
                w = merge(w, remote);
                clampPtr();
                persist();
            } else if (ms(remote["startedAt"]) > ms(w["startedAt"])) {
                // A newer workout is live: never put this older one over it.
                _pushing = false;
                _again = false;
                giveWay(remote);
                return;
            } else {
                old = closedCopy(remote);
            }
        }
        var writes = [{"update" => {"name" => Api.docName(Api.userPath("state/active")), "fields" => Fs.encFields(w)}}];
        if (old != null) {
            // An older workout was still open on the phone: save its sets
            // before this one takes its place.
            writes.add({"update" => {"name" => Api.docName(Api.userPath("workouts/" + savedId(old))), "fields" => Fs.encFields(old)}});
        }
        _api.commit(writes, method(:onPushed));
    }

    // The same id on both devices, so finishing on both never saves twice.
    static function savedId(o) {
        return "auto-" + ms(o["startedAt"]).toString();
    }

    // Start of the workout last finished or discarded on this watch.
    private static function endedHere(o) {
        var e = Application.Storage.getValue("ended");
        return e != null && ms(o["startedAt"]) == ms(e);
    }

    // A finished copy of an open workout: ticked sets only, ending at the last
    // one. Null when nothing is ticked, or when it was already ended here.
    private function closedCopy(o) {
        if (endedHere(o)) {
            return null;
        }
        var keep = [];
        var exs = listOf(o, "exercises");
        for (var i = 0; i < exs.size(); i++) {
            var sets = listOf(exs[i], "sets");
            var done = [];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] == true) {
                    done.add(sets[j]);
                }
            }
            if (done.size() > 0) {
                exs[i]["sets"] = done;
                keep.add(exs[i]);
            }
        }
        if (keep.size() == 0) {
            return null;
        }
        o["exercises"] = keep;
        o["endedAt"] = o["lastSetAt"] != null ? ms(o["lastSetAt"]) : ms(o["startedAt"]);
        return o;
    }

    // Switches to the newer workout that is live on the phone. Sets here that
    // were never sent are saved as a finished workout first.
    private function giveWay(remote) {
        var old = _dirty ? closedCopy(w) : null;
        if (old != null) {
            addToOutbox({"id" => savedId(old), "w" => old});
        }
        w = remote;
        ei = 0;
        si = 0;
        _dirty = false;
        _synced = true;
        clampPtr();
        persist();
        flushOutbox();
    }

    private function addToOutbox(item) {
        var outbox = Application.Storage.getValue("outbox");
        if (outbox == null) {
            outbox = [];
        }
        outbox.add(item);
        Application.Storage.setValue("outbox", outbox);
    }

    function onPushed(code, data) {
        _pushing = false;
        if (code == 200) {
            _synced = true;
            if (!_again) {
                _dirty = false;
            }
            Application.Storage.setValue("dirty", _dirty);
            savePtr();
            lastResult = "Synced";
        } else {
            lastResult = code < 0 ? "Phone not connected" : "Sync error " + code;
        }
        if (_again && w != null) {
            push();
        }
    }

    // Checks the phone's copy. cb.invoke(result) with :none, :updated, :ended or :error.
    function pull(cb) {
        _pullCb = cb;
        _api.getDoc(Api.userPath("state/active"), method(:onPulled));
    }

    function onPulled(code, data) {
        var result = :none;
        if (code == 200 && data instanceof Dictionary) {
            var remote = Fs.decFields(data["fields"]);
            if (endedHere(remote)) {
                // Finished or discarded here, but the phone still shows it (the
                // message didn't get through): close it there now. A finished
                // one still waiting to be sent closes it by itself.
                Application.Storage.deleteValue("remoteActive");
                if (w != null) {
                    if (!_pushing) {
                        _dirty = true;
                        push();  // put the running one back
                    }
                } else if (outboxCount() == 0) {
                    discardRemote();
                }
            } else if (w == null) {
                result = :found;
                Application.Storage.setValue("remoteActive", remote);
            } else if (!_pushing && sameWorkout(w, remote) && ms(remote["updatedAt"]) != ms(w["updatedAt"])) {
                // Same workout changed on the phone: merge, never overwrite.
                w = merge(w, remote);
                clampPtr();
                persist();
                if (_dirty) {
                    push();  // our own unsent changes, now with the phone's added
                }
                result = :updated;
            } else if (!_pushing && !sameWorkout(w, remote)) {
                if (ms(remote["startedAt"]) > ms(w["startedAt"])) {
                    giveWay(remote);  // a newer workout was started on the phone
                    result = :updated;
                } else {
                    // An older workout came back on the phone: put this one back.
                    _dirty = true;
                    push();
                }
            }
        } else if (code == 404) {
            Application.Storage.deleteValue("remoteActive");
            if (w != null && _synced && !_dirty && !_pushing) {
                // Finished or discarded on the phone.
                recorder.save();
                clearLocal();
                result = :ended;
            }
        } else {
            result = :error;
        }
        if (_pullCb != null) {
            _pullCb.invoke(result);
        }
    }

    function remoteActive() {
        return Application.Storage.getValue("remoteActive");
    }

    // What changed compared with the routine (done sets only), e.g.
    // "Added 1 set, 1 exercise", or null when nothing changed.
    function routineChangeText() {
        if (w == null || w["routineId"] == null) {
            return null;
        }
        var r = null;
        var rs = routines();
        for (var i = 0; i < rs.size(); i++) {
            if (rs[i]["id"].equals(w["routineId"])) {
                r = rs[i];
            }
        }
        if (r == null) {
            return null;
        }
        var planned = {};
        for (var i = 0; i < r["ex"].size(); i++) {
            var id = r["ex"][i]["e"];
            planned[id] = (planned[id] == null ? 0 : planned[id]) + r["ex"][i]["s"].size();
        }
        var doneCounts = {};
        var exs = exercises();
        for (var i = 0; i < exs.size(); i++) {
            var n = 0;
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] == true) {
                    n += 1;
                }
            }
            if (n > 0) {
                var id = exs[i]["exerciseId"];
                doneCounts[id] = (doneCounts[id] == null ? 0 : doneCounts[id]) + n;
            }
        }
        var addedEx = 0;
        var removedEx = 0;
        var addedSets = 0;
        var removedSets = 0;
        var ids = doneCounts.keys();
        for (var i = 0; i < ids.size(); i++) {
            if (planned[ids[i]] == null) {
                addedEx += 1;
            } else {
                var d = doneCounts[ids[i]] - planned[ids[i]];
                if (d > 0) {
                    addedSets += d;
                } else {
                    removedSets -= d;
                }
            }
        }
        var pids = planned.keys();
        for (var i = 0; i < pids.size(); i++) {
            if (doneCounts[pids[i]] == null) {
                removedEx += 1;
            }
        }
        var parts = [];
        if (addedEx > 0) {
            parts.add("+" + addedEx + (addedEx == 1 ? " exercise" : " exercises"));
        }
        if (removedEx > 0) {
            parts.add("-" + removedEx + (removedEx == 1 ? " exercise" : " exercises"));
        }
        if (addedSets > 0) {
            parts.add("+" + addedSets + (addedSets == 1 ? " set" : " sets"));
        }
        if (removedSets > 0) {
            parts.add("-" + removedSets + (removedSets == 1 ? " set" : " sets"));
        }
        if (parts.size() == 0) {
            return null;
        }
        var t = parts[0];
        for (var i = 1; i < parts.size(); i++) {
            t += ", " + parts[i];
        }
        return t;
    }

    // Makes the routine match this workout's done sets: saved to Firestore
    // (only the exercise list changes) and to the watch's own copy, so the
    // next start already uses it.
    private function applyRoutineUpdate(keep) {
        var rid = w["routineId"];
        if (rid == null) {
            return;
        }
        var rexs = [];
        var compact = [];
        var p = payload();
        var old = null;
        if (p != null && p["routines"] != null) {
            for (var i = 0; i < p["routines"].size(); i++) {
                var g = p["routines"][i]["g"];
                if (p["routines"][i]["id"].equals(rid) && (old == null || g == null || w["gym"] == null || g.equals(w["gym"]))) {
                    old = p["routines"][i];
                }
            }
        }
        for (var i = 0; i < keep.size(); i++) {
            var e = keep[i];
            var sets = [];
            var cs = [];
            for (var j = 0; j < e["sets"].size(); j++) {
                var x = e["sets"][j];
                sets.add({"kind" => x["kind"], "kg" => x["kg"], "reps" => x["reps"]});
                cs.add({"k" => x["kind"], "w" => x["kg"], "r" => x["reps"]});
            }
            rexs.add({
                "id" => newId(10),
                "exerciseId" => e["exerciseId"],
                "name" => e["name"],
                "restSeconds" => e["restSeconds"] == null ? 0 : e["restSeconds"],
                "sets" => sets
            });
            var c = {"e" => e["exerciseId"], "n" => e["name"], "r" => e["restSeconds"], "s" => cs, "b" => null, "p" => "", "a" => ""};
            if (old != null) {
                for (var k = 0; k < old["ex"].size(); k++) {
                    var o = old["ex"][k];
                    if (o["e"].equals(e["exerciseId"])) {
                        c["b"] = o["b"];
                        c["p"] = o["p"];
                        c["a"] = o["a"];
                    }
                }
            }
            compact.add(c);
        }
        if (old != null) {
            old["ex"] = compact;
            savePayload(p);
        }
        // Sent together with the workout (see flushOutbox), so it is retried
        // if the phone isn't connected right now.
        _routineWrite = {
            "update" => {
                "name" => Api.docName(Api.userPath("routines/" + rid)),
                "fields" => Fs.encFields({"exercises" => rexs, "updatedAt" => nowMs()})
            },
            "updateMask" => {"fieldPaths" => ["exercises", "updatedAt"]}
        };
    }

    // Updates the watch's copy of "last time" and records right away, so the
    // next workout shows them even before the phone app recalculates.
    private function rememberResults(keep) {
        var p = payload();
        if (p == null || p["routines"] == null) {
            return;
        }
        for (var i = 0; i < keep.size(); i++) {
            var e = keep[i];
            var txt = "";
            var best = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
            var sessVol = 0.0;
            var sessReps = 0.0;
            for (var j = 0; j < e["sets"].size(); j++) {
                var x = e["sets"][j];
                // "Last time": one entry per set, in order (left/right sets alternate).
                txt += (txt.length() > 0 ? "," : "") + (x["kg"] == null ? "" : fmtKg(x["kg"])) + "x" + (x["reps"] == null ? "" : x["reps"]);
                if (x["reps"] != null && x["reps"] > 0 && !x["kind"].equals("warmup")) {
                    var kg = x["kg"] == null ? 0.0 : x["kg"].toFloat();
                    if (kg > 0) {
                        best[0] = max(best[0], kg);
                        best[1] = max(best[1], orm(kg, x["reps"]));
                        best[2] = max(best[2], kg * x["reps"]);
                        sessVol += kg * x["reps"];
                    } else {
                        best[4] = max(best[4], x["reps"].toFloat());
                        sessReps += x["reps"];
                    }
                }
            }
            best[3] = sessVol;
            best[5] = sessReps;
            for (var r = 0; r < p["routines"].size(); r++) {
                // Only routines at the same gym, unless shared between both gyms.
                var g = p["routines"][r]["g"];
                if (g != null && w["gym"] != null && !g.equals(w["gym"]) && !sharedOn(e["exerciseId"])) {
                    continue;
                }
                var ex = p["routines"][r]["ex"];
                for (var k = 0; k < ex.size(); k++) {
                    if (ex[k]["e"].equals(e["exerciseId"])) {
                        ex[k]["p"] = txt;
                        ex[k]["t"] = null; // the phone sends a fresh hint
                        var b = padBest(ex[k]["b"] == null ? [] : ex[k]["b"]);
                        for (var m = 0; m < 6; m++) {
                            b[m] = max(b[m], best[m]);
                        }
                        ex[k]["b"] = b;
                    }
                }
            }
        }
        savePayload(p);
    }

    // ---- Inactivity ------------------------------------------------------------

    private static function ms(v) {
        return v == null ? 0l : v.toLong();
    }

    // Seconds since the last ticked set or "I'm still here" (else since the start).
    function idleSec() {
        if (w == null) {
            return 0;
        }
        var last = ms(w["startedAt"]);
        var a = ms(w["lastSetAt"]);
        var b = ms(w["aliveAt"]);
        if (a > last) {
            last = a;
        }
        if (b > last) {
            last = b;
        }
        return ((nowMs() - last) / 1000l).toNumber();
    }

    function stillHere() {
        if (w != null) {
            w["aliveAt"] = nowMs();
            changed();
        }
    }

    // Saves the workout ending at the last ticked set (nothing ticked: discards).
    // Uses the same document id as the phone ("auto-<start>") so it's never saved twice.
    function finishIdle() {
        if (w == null) {
            return;
        }
        if (doneCount() == 0) {
            discard();
            return;
        }
        _auto = true;
        finish(false);
        _auto = false;
    }

    // Saves the workout: to Garmin (activity) and to Firestore (history).
    // updateRoutine asks the phone to make the routine match this workout.
    function finish(updateRoutine) {
        if (w == null) {
            return;
        }

        var exs = w["exercises"];
        var keep = [];
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            var done = [];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] == true) {
                    done.add(sets[j]);
                }
            }
            if (done.size() > 0) {
                var e = exs[i];
                e["sets"] = done;
                keep.add(e);
            }
        }
        w["exercises"] = keep;
        _routineWrite = null;
        if (updateRoutine && keep.size() > 0) {
            applyRoutineUpdate(keep);
        }
        rememberResults(keep);
        w["endedAt"] = _auto ? (w["lastSetAt"] != null ? ms(w["lastSetAt"]) : ms(w["startedAt"])) : nowMs();
        w["updatedAt"] = nowMs();
        // Heart rate and calories from the Garmin recording, shown on the phone.
        if (recorder.isRecording()) {
            var sum = Recorder.summary();
            var keys = sum.keys();
            for (var k = 0; k < keys.size(); k++) {
                w[keys[k]] = sum[keys[k]];
            }
        }
        recorder.save();
        Application.Storage.setValue("ended", ms(w["startedAt"]));
        if (keep.size() > 0) {
            var item = {"id" => savedId(w), "w" => w};
            if (_routineWrite != null) {
                item["rw"] = _routineWrite;
            }
            addToOutbox(item);
        } else {
            pull(null);  // closes it on the phone
        }
        clearLocal();
        flushOutbox();
    }

    function discard() {
        recorder.discard();
        if (w != null) {
            Application.Storage.setValue("ended", ms(w["startedAt"]));
        }
        clearLocal();
        pull(null);  // closes it on the phone (checked again every 15 s)
    }

    private function discardRemote() {
        _api.commit([{"delete" => Api.docName(Api.userPath("state/active"))}], null);
    }

    private function clearLocal() {
        w = null;
        ei = 0;
        si = 0;
        _dirty = false;
        _synced = false;
        Application.Storage.deleteValue("active");
        Application.Storage.deleteValue("ptr");
        Application.Storage.deleteValue("dirty");
    }

    function outboxCount() {
        var o = Application.Storage.getValue("outbox");
        return o == null ? 0 : o.size();
    }

    // Sends finished workouts one by one, then clears the phone's "in progress".
    function flushOutbox() {
        if (Demo.ON) {
            // Demo workouts are never sent anywhere.
            Application.Storage.deleteValue("outbox");
            return;
        }
        var o = Application.Storage.getValue("outbox");
        if (_outboxBusy || o == null || o.size() == 0) {
            return;
        }
        _outboxBusy = true;
        // Already saved from the phone? Then join the two copies.
        var first = o[0] as Dictionary;
        _api.getDoc(Api.userPath("workouts/" + first["id"]), method(:onOutboxRead));
    }

    function onOutboxRead(code, data) {
        var o = Application.Storage.getValue("outbox");
        if ((code != 200 && code != 404) || o == null || o.size() == 0) {
            _outboxBusy = false;  // no link: retry() tries again
            return;
        }
        var item = o[0] as Dictionary;
        var fin = item["w"];
        if (code == 200 && data instanceof Dictionary) {
            var there = Fs.decFields(data["fields"]);
            // Times, title and notes set on the phone's Save page stay.
            var own = ["startedAt", "endedAt", "name", "notes"];
            var kept = {};
            for (var i = 0; i < own.size(); i++) {
                kept[own[i]] = there[own[i]];
            }
            var body = ["avgHr", "maxHr", "kcal"];
            for (var i = 0; i < body.size(); i++) {
                if (fin[body[i]] != null) {
                    kept[body[i]] = fin[body[i]];
                }
            }
            fin = merge(fin, there);
            var keys = kept.keys();
            for (var i = 0; i < keys.size(); i++) {
                if (kept[keys[i]] != null) {
                    fin[keys[i]] = kept[keys[i]];
                }
            }
        }
        var writes = [{"update" => {"name" => Api.docName(Api.userPath("workouts/" + item["id"])), "fields" => Fs.encFields(fin)}}];
        if (item["rw"] != null) {
            writes.add(item["rw"]);
        }
        _api.commit(writes, method(:onOutboxSent));
    }

    function onOutboxSent(code, data) {
        _outboxBusy = false;
        if (code == 200) {
            var o = Application.Storage.getValue("outbox");
            if (o != null && o.size() > 0) {
                Application.Storage.setValue("outbox", o.slice(1, null));
            }
            if (w == null && outboxCount() == 0) {
                pull(null);  // closes it on the phone, unless a newer one is running there
            }
            flushOutbox();
        }
    }

    // Called by a timer: retries anything that didn't go through.
    function retry() {
        if (_dirty && !_pushing) {
            push();
        }
        flushOutbox();
    }
}
