import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Colours shared with the phone app.
module C {
    const BLUE = 0x2F8CFF;
    const GREEN = 0x34C759;
    const DONE = 0x1F7A3A;
    const GRAY = 0x8E8E93;
    const DARK = 0x2C2C2E;
    const GOLD = 0xFFCC00;
}

// ---- Small helpers ----------------------------------------------------------

function fmtKg(v) {
    if (v == null) {
        return "--";
    }
    var f = v.toFloat();
    if (f == f.toNumber().toFloat()) {
        return f.toNumber().toString();
    }
    return f.format("%.1f");
}

function fmtTime(sec) {
    if (sec < 0) {
        sec = 0;
    }
    var h = sec / 3600;
    var m = (sec % 3600) / 60;
    var s = sec % 60;
    if (h > 0) {
        return h + ":" + m.format("%02d") + ":" + s.format("%02d");
    }
    return m + ":" + s.format("%02d");
}

function vibrate(ms, times) {
    if (!(Attention has :vibrate)) {
        return;
    }
    var p = [];
    for (var i = 0; i < times; i++) {
        p.add(new Attention.VibeProfile(100, ms));
        if (i < times - 1) {
            p.add(new Attention.VibeProfile(0, 150));
        }
    }
    Attention.vibrate(p);
}

function clear(dc) {
    dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
    dc.clear();
}

function text(dc, x, y, font, color, s) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x, y, font, s, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
}

// A rounded button across the bottom of the round screen.
function bottomButton(dc, label, color) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle(w * 0.22, h * 0.76, w * 0.56, h * 0.13, h * 0.065);
    text(dc, w / 2, h * 0.825, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, label);
}

// ============================================================================
// Pairing
// ============================================================================

class PairView extends WatchUi.View {
    var status = "";

    function initialize() {
        View.initialize();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        text(dc, w / 2, h * 0.2, Graphics.FONT_MEDIUM, C.BLUE, "Pair Lift Log");
        text(dc, w / 2, h * 0.43, Graphics.FONT_TINY, Graphics.COLOR_WHITE, "On your phone open\nProfile > Settings >\nPair watch, then tap here");
        text(dc, w / 2, h * 0.68, Graphics.FONT_XTINY, C.GRAY, status);
        bottomButton(dc, "Enter code", C.BLUE);
    }

    function startPairing(code) {
        status = "Pairing...";
        WatchUi.requestUpdate();
        getApp().api.pair(code, method(:onPaired));
    }

    function onPaired(ok, msg) {
        if (ok) {
            vibrate(200, 1);
            getApp().session.fetchPayload(null);
            var v = new HomeView();
            WatchUi.switchToView(v, new HomeDelegate(v), WatchUi.SLIDE_LEFT);
        } else {
            status = msg;
            WatchUi.requestUpdate();
        }
    }
}

class PairDelegate extends WatchUi.BehaviorDelegate {
    private var _view;

    function initialize(view) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onTap(evt) {
        return openPicker();
    }

    function onSelect() {
        return openPicker();
    }

    private function openPicker() {
        var digits = [];
        var defaults = [];
        for (var i = 0; i < 6; i++) {
            digits.add(new NumberFactory(0, 9, 1, ""));
            defaults.add(0);
        }
        WatchUi.pushView(new WatchUi.Picker({
            :title => pickerTitle("Code"),
            :pattern => digits,
            :defaults => defaults
        }), new CodePickerDelegate(_view), WatchUi.SLIDE_UP);
        return true;
    }
}

class CodePickerDelegate extends WatchUi.PickerDelegate {
    private var _view;

    function initialize(view) {
        PickerDelegate.initialize();
        _view = view;
    }

    function onAccept(values) {
        var code = "";
        for (var i = 0; i < values.size(); i++) {
            code += values[i].toNumber().toString();
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        _view.startPairing(code);
        return true;
    }

    function onCancel() {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// ============================================================================
// Number pickers (code digits, kg, reps)
// ============================================================================

function pickerTitle(s) {
    return new WatchUi.Text({
        :text => s,
        :color => Graphics.COLOR_WHITE,
        :font => Graphics.FONT_SMALL,
        :locX => WatchUi.LAYOUT_HALIGN_CENTER,
        :locY => WatchUi.LAYOUT_VALIGN_BOTTOM
    });
}

class NumberFactory extends WatchUi.PickerFactory {
    private var _min;
    private var _max;
    private var _step;
    private var _unit;

    function initialize(min, max, step, unit) {
        PickerFactory.initialize();
        _min = min;
        _max = max;
        _step = step;
        _unit = unit;
    }

    function getSize() {
        return ((_max - _min) / _step).toNumber() + 1;
    }

    function getValue(index) {
        return _min + index * _step;
    }

    function indexOf(v) {
        if (v == null) {
            return 0;
        }
        var i = ((v.toFloat() - _min) / _step + 0.5).toNumber();
        return i < 0 ? 0 : (i >= getSize() ? getSize() - 1 : i);
    }

    function getDrawable(index, selected) {
        return new WatchUi.Text({
            :text => fmtKg(getValue(index)) + _unit,
            :color => selected ? Graphics.COLOR_WHITE : Graphics.COLOR_LT_GRAY,
            :font => Graphics.FONT_NUMBER_MILD,
            :locX => WatchUi.LAYOUT_HALIGN_CENTER,
            :locY => WatchUi.LAYOUT_VALIGN_CENTER
        });
    }
}

function openValuePicker(isKg) {
    var s = getApp().session.curSet();
    if (s == null) {
        return;
    }
    var f = isKg ? new NumberFactory(0.0, 300.0, 0.5, "") : new NumberFactory(0, 100, 1, "");
    var cur = isKg ? s["kg"] : s["reps"];
    if (cur == null) {
        cur = isKg ? 20 : 8;
    }
    WatchUi.pushView(new WatchUi.Picker({
        :title => pickerTitle(isKg ? "Weight (kg)" : "Reps"),
        :pattern => [f],
        :defaults => [f.indexOf(cur)]
    }), new ValuePickerDelegate(isKg), WatchUi.SLIDE_UP);
}

class ValuePickerDelegate extends WatchUi.PickerDelegate {
    private var _isKg;

    function initialize(isKg) {
        PickerDelegate.initialize();
        _isKg = isKg;
    }

    function onAccept(values) {
        if (_isKg) {
            getApp().session.setKg(values[0].toFloat());
        } else {
            getApp().session.setReps(values[0].toNumber());
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }

    function onCancel() {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// ============================================================================
// Home: routines from the phone
// ============================================================================

class HomeView extends WatchUi.View {
    private var _opened = false;
    var status = "";

    function initialize() {
        View.initialize();
    }

    function onShow() {
        var app = getApp();
        app.screen = :home;
        // Reopen a workout that was running when the app closed.
        if (!_opened && app.session.w != null) {
            _opened = true;
            openWorkout();
            return;
        }
        _opened = true;
        refresh();
    }

    function refresh() {
        var s = getApp().session;
        status = "Updating...";
        s.fetchPayload(method(:onPayload));
        s.pull(method(:onPulled));
        s.flushOutbox();
        WatchUi.requestUpdate();
    }

    function onPayload(ok) {
        status = ok ? "" : "Phone not connected";
        WatchUi.requestUpdate();
    }

    function onPulled(result) {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var s = getApp().session;
        clear(dc);
        text(dc, w / 2, h * 0.17, Graphics.FONT_MEDIUM, C.BLUE, "Lift Log");
        var n = s.routines().size();
        var line;
        if (s.w != null) {
            line = "Workout in progress\n" + s.w["name"];
        } else if (s.remoteActive() != null) {
            line = "Phone workout running\n" + s.remoteActive()["name"];
        } else if (n == 0) {
            line = "No routines yet.\nMake one in the phone app.";
        } else {
            line = n + (n == 1 ? " routine" : " routines") + "\nready to start";
        }
        text(dc, w / 2, h * 0.42, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, line);
        var waiting = s.outboxCount();
        var foot = waiting > 0 ? waiting + " workout(s) waiting to sync" : status;
        text(dc, w / 2, h * 0.64, Graphics.FONT_XTINY, C.GRAY, foot);
        bottomButton(dc, s.w != null ? "Resume" : "Start", C.BLUE);
    }
}

function openWorkout() {
    var v = new WorkoutView();
    WatchUi.switchToView(v, new WorkoutDelegate(v), WatchUi.SLIDE_LEFT);
}

function goHome() {
    var v = new HomeView();
    WatchUi.switchToView(v, new HomeDelegate(v), WatchUi.SLIDE_RIGHT);
}

class HomeDelegate extends WatchUi.BehaviorDelegate {
    private var _view;

    function initialize(view) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onTap(evt) {
        return onSelect();
    }

    function onSelect() {
        var s = getApp().session;
        if (s.w != null) {
            openWorkout();
            return true;
        }
        var menu = new WatchUi.Menu2({:title => "Start workout"});
        if (s.remoteActive() != null) {
            menu.addItem(new WatchUi.MenuItem("Join phone workout", s.remoteActive()["name"], :join, null));
        }
        var rs = s.routines();
        for (var i = 0; i < rs.size(); i++) {
            var n = rs[i]["ex"].size();
            menu.addItem(new WatchUi.MenuItem(rs[i]["name"], n + (n == 1 ? " exercise" : " exercises"), i, null));
        }
        menu.addItem(new WatchUi.MenuItem("Refresh", "Get routines from phone", :refresh, null));
        menu.addItem(new WatchUi.MenuItem("Unpair watch", null, :unpair, null));
        WatchUi.pushView(menu, new HomeMenuDelegate(_view), WatchUi.SLIDE_UP);
        return true;
    }

    function onMenu() {
        return onSelect();
    }
}

class HomeMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _view;

    function initialize(view) {
        Menu2InputDelegate.initialize();
        _view = view;
    }

    function onSelect(item) {
        var id = item.getId();
        var app = getApp();
        var s = app.session;
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        if (id instanceof Number) {
            s.startRoutine(s.routines()[id]);
            openWorkout();
        } else if (id == :join) {
            s.adopt(s.remoteActive());
            openWorkout();
        } else if (id == :refresh) {
            _view.refresh();
        } else if (id == :unpair) {
            app.api.unpair();
            var v = new PairView();
            WatchUi.switchToView(v, new PairDelegate(v), WatchUi.SLIDE_RIGHT);
        }
    }
}

// ============================================================================
// Workout: one set at a time
// ============================================================================

class WorkoutView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onShow() {
        var app = getApp();
        app.screen = :workout;
        if (app.session.w != null) {
            app.session.recorder.start();
        }
    }

    function onHide() {
        if (getApp().screen == :workout) {
            getApp().screen = null;
        }
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var s = getApp().session;
        clear(dc);
        if (s.w == null) {
            text(dc, w / 2, h / 2, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, "Workout ended");
            return;
        }
        // Top: time and heart rate
        var hr = Recorder.heartRate();
        var top = fmtTime(s.elapsedSec()) + (hr == null ? "" : "   " + hr + " bpm");
        text(dc, w / 2, h * 0.1, Graphics.FONT_XTINY, C.GRAY, top);

        var e = s.curEx();
        var set = s.curSet();
        if (e == null || set == null) {
            text(dc, w / 2, h * 0.45, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, "No exercises.\nAdd them on the phone.");
            return;
        }
        text(dc, w / 2, h * 0.2, Graphics.FONT_SMALL, C.BLUE, e["name"]);
        text(dc, w / 2, h * 0.29, Graphics.FONT_XTINY, Graphics.COLOR_WHITE,
            s.setNumberLabel() + "   (" + (s.ei + 1) + "/" + s.exercises().size() + ")");

        // Weight and reps, each tappable
        var done = set["done"] == true;
        if (done) {
            dc.setColor(C.DONE, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 0.1, h * 0.36, w * 0.8, h * 0.28, h * 0.05);
        } else {
            dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 0.1, h * 0.36, w * 0.38, h * 0.28, h * 0.05);
            dc.fillRoundedRectangle(w * 0.52, h * 0.36, w * 0.38, h * 0.28, h * 0.05);
        }
        text(dc, w * 0.29, h * 0.47, Graphics.FONT_NUMBER_MILD, Graphics.COLOR_WHITE, fmtKg(set["kg"]));
        text(dc, w * 0.29, h * 0.585, Graphics.FONT_XTINY, C.GRAY, "kg");
        text(dc, w * 0.71, h * 0.47, Graphics.FONT_NUMBER_MILD, Graphics.COLOR_WHITE, set["reps"] == null ? "--" : set["reps"].toString());
        text(dc, w * 0.71, h * 0.585, Graphics.FONT_XTINY, C.GRAY, "reps");

        var info = s.doneCount() + " sets  " + s.volume().toNumber() + " kg";
        if (s.outboxCount() > 0 || s.isDirty()) {
            info += "  *";
        }
        text(dc, w / 2, h * 0.69, Graphics.FONT_XTINY, C.GRAY, info);

        if (s.allDone()) {
            bottomButton(dc, "Finish", C.BLUE);
        } else {
            bottomButton(dc, done ? "Undo" : "Done", done ? C.DARK : C.GREEN);
        }
    }
}

class WorkoutDelegate extends WatchUi.BehaviorDelegate {
    private var _view;

    function initialize(view) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onTap(evt) {
        var s = getApp().session;
        if (s.w == null) {
            goHome();
            return true;
        }
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        var w = dev.screenWidth;
        var h = dev.screenHeight;
        var x = xy[0];
        var y = xy[1];
        if (y > h * 0.34 && y < h * 0.66 && s.curSet() != null) {
            openValuePicker(x < w / 2);
            return true;
        }
        if (y > h * 0.72) {
            return onSelect();
        }
        return true;
    }

    // Start button / Done
    function onSelect() {
        var s = getApp().session;
        if (s.w == null) {
            goHome();
            return true;
        }
        if (s.allDone() && s.curSet() != null && s.curSet()["done"] == true) {
            openFinishMenu();
            return true;
        }
        var restFor = s.curEx() == null ? 0 : s.curEx()["restSeconds"];
        var wasDone = s.curSet() != null && s.curSet()["done"] == true;
        var prs = s.completeSet();
        if (!wasDone) {
            getApp().startRest(restFor, prs);
            if (prs.size() > 0) {
                vibrate(600, 2);
            } else {
                vibrate(80, 1);
            }
            WatchUi.pushView(new RestView(), new RestDelegate(), WatchUi.SLIDE_UP);
        }
        WatchUi.requestUpdate();
        return true;
    }

    // Swipe up / down: next and previous set
    function onNextPage() {
        getApp().session.nextSet();
        WatchUi.requestUpdate();
        return true;
    }

    function onPreviousPage() {
        getApp().session.prevSet();
        WatchUi.requestUpdate();
        return true;
    }

    // Back opens the menu so a workout isn't closed by accident.
    function onBack() {
        openWorkoutMenu();
        return true;
    }

    function onMenu() {
        openWorkoutMenu();
        return true;
    }
}

function openWorkoutMenu() {
    var s = getApp().session;
    if (s.w == null) {
        goHome();
        return;
    }
    var menu = new WatchUi.Menu2({:title => s.w["name"]});
    if (s.curSet() != null) {
        menu.addItem(new WatchUi.MenuItem("Weight", fmtKg(s.curSet()["kg"]) + " kg", :kg, null));
        menu.addItem(new WatchUi.MenuItem("Reps", s.curSet()["reps"] == null ? "--" : s.curSet()["reps"].toString(), :reps, null));
    }
    var exs = s.exercises();
    if (s.ei < exs.size() - 1) {
        menu.addItem(new WatchUi.MenuItem("Next exercise", exs[s.ei + 1]["name"], :nextEx, null));
    }
    if (s.ei > 0) {
        menu.addItem(new WatchUi.MenuItem("Previous exercise", exs[s.ei - 1]["name"], :prevEx, null));
    }
    if (exs.size() > 1) {
        menu.addItem(new WatchUi.MenuItem("All exercises", null, :list, null));
    }
    if (s.curEx() != null) {
        menu.addItem(new WatchUi.MenuItem("Add set", null, :addSet, null));
        if (s.curEx()["sets"].size() > 1) {
            menu.addItem(new WatchUi.MenuItem("Remove this set", null, :removeSet, null));
        }
    }
    menu.addItem(new WatchUi.MenuItem("Finish workout", "Save to phone and Garmin", :finish, null));
    menu.addItem(new WatchUi.MenuItem("Discard workout", null, :discard, null));
    WatchUi.pushView(menu, new WorkoutMenuDelegate(), WatchUi.SLIDE_UP);
}

class WorkoutMenuDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item) {
        var id = item.getId();
        var s = getApp().session;
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        if (id == :kg) {
            openValuePicker(true);
        } else if (id == :reps) {
            openValuePicker(false);
        } else if (id == :nextEx) {
            s.nextExercise();
        } else if (id == :prevEx) {
            s.prevExercise();
        } else if (id == :list) {
            openExerciseList();
        } else if (id == :addSet) {
            s.addSet();
        } else if (id == :removeSet) {
            s.removeSet();
        } else if (id == :finish) {
            openFinishMenu();
        } else if (id == :discard) {
            var m = new WatchUi.Menu2({:title => "Discard?"});
            m.addItem(new WatchUi.MenuItem("Keep going", null, :no, null));
            m.addItem(new WatchUi.MenuItem("Discard workout", "Nothing is saved", :yes, null));
            WatchUi.pushView(m, new ConfirmDelegate(:discard), WatchUi.SLIDE_UP);
        }
        WatchUi.requestUpdate();
    }
}

function openFinishMenu() {
    var s = getApp().session;
    var m = new WatchUi.Menu2({:title => "Finish?"});
    m.addItem(new WatchUi.MenuItem("Save workout", s.doneCount() + " sets done", :yes, null));
    m.addItem(new WatchUi.MenuItem("Keep going", null, :no, null));
    WatchUi.pushView(m, new ConfirmDelegate(:finish), WatchUi.SLIDE_UP);
}

class ConfirmDelegate extends WatchUi.Menu2InputDelegate {
    private var _what;

    function initialize(what) {
        Menu2InputDelegate.initialize();
        _what = what;
    }

    function onSelect(item) {
        var s = getApp().session;
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        if (item.getId() != :yes) {
            return;
        }
        if (_what == :finish) {
            var summary = {
                "name" => s.w["name"],
                "time" => s.elapsedSec(),
                "sets" => s.doneCount(),
                "volume" => s.volume().toNumber()
            };
            s.finish();
            vibrate(300, 1);
            var v = new DoneView(summary);
            WatchUi.switchToView(v, new DoneDelegate(), WatchUi.SLIDE_LEFT);
        } else {
            s.discard();
            goHome();
        }
    }
}

function openExerciseList() {
    var s = getApp().session;
    var exs = s.exercises();
    var m = new WatchUi.Menu2({:title => "Exercises"});
    for (var i = 0; i < exs.size(); i++) {
        var sets = exs[i]["sets"];
        var d = 0;
        for (var j = 0; j < sets.size(); j++) {
            if (sets[j]["done"] == true) {
                d += 1;
            }
        }
        m.addItem(new WatchUi.MenuItem(exs[i]["name"], d + "/" + sets.size() + " sets done", i, null));
    }
    WatchUi.pushView(m, new ExerciseListDelegate(), WatchUi.SLIDE_UP);
}

class ExerciseListDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item) {
        getApp().session.goToExercise(item.getId());
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        WatchUi.requestUpdate();
    }
}

// ============================================================================
// Rest timer (and the trophy when a set beats a record)
// ============================================================================

class RestView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onShow() {
        getApp().screen = :rest;
    }

    function onHide() {
        if (getApp().screen == :rest) {
            getApp().screen = null;
        }
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var app = getApp();
        var s = app.session;
        clear(dc);
        var prs = app.restPrs;
        if (prs != null && prs.size() > 0) {
            dc.setColor(C.GOLD, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 0.15, h * 0.08, w * 0.7, h * 0.17, h * 0.04);
            var label = "";
            for (var i = 0; i < prs.size(); i++) {
                label += (i > 0 ? ", " : "") + prs[i];
            }
            text(dc, w / 2, h * 0.135, Graphics.FONT_XTINY, Graphics.COLOR_BLACK, "NEW RECORD");
            text(dc, w / 2, h * 0.195, Graphics.FONT_XTINY, Graphics.COLOR_BLACK, label);
        } else {
            text(dc, w / 2, h * 0.17, Graphics.FONT_SMALL, C.GREEN, "Set done");
        }
        var left = app.restLeft();
        if (app.restTotal > 0) {
            text(dc, w / 2, h * 0.33, Graphics.FONT_XTINY, C.GRAY, "Rest");
            text(dc, w / 2, h * 0.45, Graphics.FONT_NUMBER_MEDIUM, Graphics.COLOR_WHITE, fmtTime(left));
            // progress ring
            var frac = left.toFloat() / app.restTotal;
            dc.setPenWidth(8);
            dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
            dc.drawArc(w / 2, h / 2, w / 2 - 6, Graphics.ARC_CLOCKWISE, 90, 90 - 359);
            if (frac > 0) {
                dc.setColor(C.BLUE, Graphics.COLOR_TRANSPARENT);
                dc.drawArc(w / 2, h / 2, w / 2 - 6, Graphics.ARC_CLOCKWISE, 90, 90 - (360 * frac).toNumber());
            }
            dc.setPenWidth(1);
        } else {
            text(dc, w / 2, h * 0.33, Graphics.FONT_XTINY, C.GRAY, "Resting");
            text(dc, w / 2, h * 0.45, Graphics.FONT_NUMBER_MEDIUM, Graphics.COLOR_WHITE, fmtTime(-left));
        }
        var e = s.curEx();
        var set = s.curSet();
        if (e != null && set != null && set["done"] != true) {
            text(dc, w / 2, h * 0.6, Graphics.FONT_XTINY, C.GRAY, "Next: " + e["name"]);
            text(dc, w / 2, h * 0.665, Graphics.FONT_XTINY, Graphics.COLOR_WHITE, fmtKg(set["kg"]) + " kg x " + (set["reps"] == null ? "--" : set["reps"]));
        }
        if (app.restTotal > 0) {
            text(dc, w * 0.2, h * 0.82, Graphics.FONT_SMALL, C.GRAY, "-15");
            text(dc, w * 0.8, h * 0.82, Graphics.FONT_SMALL, C.GRAY, "+15");
        }
        text(dc, w / 2, h * 0.82, Graphics.FONT_SMALL, C.BLUE, "Skip");
    }
}

class RestDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onTap(evt) {
        var app = getApp();
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        if (app.restTotal > 0 && xy[1] > dev.screenHeight * 0.7) {
            if (xy[0] < dev.screenWidth * 0.33) {
                app.addRest(-15);
                return true;
            }
            if (xy[0] > dev.screenWidth * 0.67) {
                app.addRest(15);
                return true;
            }
        }
        return skip();
    }

    function onSelect() {
        return skip();
    }

    function onBack() {
        return skip();
    }

    private function skip() {
        getApp().stopRest();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// ============================================================================
// Done
// ============================================================================

class DoneView extends WatchUi.View {
    private var _sum;

    function initialize(sum) {
        View.initialize();
        _sum = sum;
    }

    function onShow() {
        getApp().screen = :done;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        text(dc, w / 2, h * 0.18, Graphics.FONT_MEDIUM, C.GREEN, "Nice work!");
        text(dc, w / 2, h * 0.3, Graphics.FONT_SMALL, Graphics.COLOR_WHITE, _sum["name"]);
        text(dc, w / 2, h * 0.45, Graphics.FONT_TINY, Graphics.COLOR_WHITE,
            fmtTime(_sum["time"]) + "   " + _sum["sets"] + " sets\n" + _sum["volume"] + " kg");
        var waiting = getApp().session.outboxCount();
        text(dc, w / 2, h * 0.64, Graphics.FONT_XTINY, C.GRAY,
            waiting > 0 ? "Sending to phone..." : "Saved to phone and Garmin");
        bottomButton(dc, "Done", C.BLUE);
    }
}

class DoneDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onTap(evt) {
        goHome();
        return true;
    }

    function onSelect() {
        goHome();
        return true;
    }

    function onBack() {
        goHome();
        return true;
    }
}
