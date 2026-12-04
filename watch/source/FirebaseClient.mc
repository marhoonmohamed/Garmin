import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;

// Talks to Firebase over HTTPS. Requests go through Garmin Connect Mobile on
// the paired phone. Nothing is stored only in memory: sets wait in a queue in
// Application.Storage until Firestore confirms each save.
class FirebaseClient {
    private const FIRESTORE = "https://firestore.googleapis.com/v1/projects/";

    private var _listener as StatusView?;
    private var _idToken as String?;
    private var _idTokenExpiry as Number = 0;
    private var _next as Symbol?;
    private var _pairCode as String?;
    private var _busy as Boolean = false;

    function initialize() {
    }

    static function isPaired() as Boolean {
        return Application.Storage.getValue("refreshToken") != null;
    }

    function setListener(listener as StatusView) as Void {
        _listener = listener;
    }

    function pendingCount() as Number {
        return queue().size();
    }

    // ---- Pairing ---------------------------------------------------------

    function pair(code as String) as Void {
        _pairCode = code;
        status("Checking code " + code + "...");
        Communications.makeWebRequest(
            docsUrl() + "/pairing/" + code,
            {"key" => Config.API_KEY},
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onPairingDoc)
        );
    }

    function onPairingDoc(code as Number, data as Dictionary or String or Null) as Void {
        if (code != 200 || !(data instanceof Dictionary)) {
            status(code == 404 || code == 403 ? "Code not found or expired" : "Pairing failed (" + code + ")");
            return;
        }
        var fields = data["fields"] as Dictionary;
        var rt = (fields["refreshToken"] as Dictionary)["stringValue"] as String;
        var uid = (fields["uid"] as Dictionary)["stringValue"] as String;
        Application.Storage.setValue("refreshToken", rt);
        Application.Storage.setValue("uid", uid);
        _idToken = null;
        withToken(:deletePairing);
    }

    function deletePairing() as Void {
        Communications.makeWebRequest(
            docsUrl() + "/pairing/" + _pairCode + "?key=" + Config.API_KEY,
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_DELETE,
                :headers => authHeaders(),
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onPairingDeleted)
        );
    }

    function onPairingDeleted(code as Number, data as Dictionary or String or Null) as Void {
        // Even if the delete fails, the code expires by itself in 10 minutes.
        status("Paired");
        if (_listener != null) {
            _listener.onPaired();
        }
    }

    function unpair() as Void {
        Application.Storage.deleteValue("refreshToken");
        Application.Storage.deleteValue("uid");
        _idToken = null;
    }

    // ---- Sending sets ----------------------------------------------------

    // Saves the set on the watch first, then tries to upload everything waiting.
    function queueTestSet(kg as Float, reps as Number) as Void {
        var q = queue();
        q.add({
            "exercise" => "Test set",
            "kg" => kg,
            "reps" => reps,
            "createdAt" => isoNow()
        });
        Application.Storage.setValue("queue", q);
        flush();
    }

    function flush() as Void {
        if (_busy) {
            return;
        }
        if (queue().size() == 0) {
            status("All sets saved");
            return;
        }
        _busy = true;
        withToken(:postFirst);
    }

    function postFirst() as Void {
        var q = queue();
        if (q.size() == 0) {
            _busy = false;
            status("All sets saved");
            return;
        }
        var s = q[0] as Dictionary;
        var body = {
            "fields" => {
                "exercise" => {"stringValue" => s["exercise"]},
                "kg" => {"doubleValue" => s["kg"]},
                "reps" => {"integerValue" => (s["reps"] as Number).toString()},
                "source" => {"stringValue" => "watch"},
                "createdAt" => {"timestampValue" => s["createdAt"]}
            }
        };
        status("Sending... (" + q.size() + " waiting)");
        Communications.makeWebRequest(
            docsUrl() + "/users/" + Application.Storage.getValue("uid") + "/testSets?key=" + Config.API_KEY,
            body,
            {
                :method => Communications.HTTP_REQUEST_METHOD_POST,
                :headers => authHeaders(),
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onPosted)
        );
    }

    function onPosted(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 200) {
            var q = queue();
            if (q.size() > 0) {
                q = q.slice(1, null);
                Application.Storage.setValue("queue", q);
            }
            postFirst();
            return;
        }
        _busy = false;
        if (code == 401 || code == 403) {
            _idToken = null;
        }
        status(code < 0 ? offlineText(code) : "Not sent (" + code + "), kept on watch");
    }

    // ---- Tokens ----------------------------------------------------------

    // Runs `next` once a fresh ID token is available.
    private function withToken(next as Symbol) as Void {
        if (_idToken != null && Time.now().value() < _idTokenExpiry) {
            method(next).invoke();
            return;
        }
        _next = next;
        Communications.makeWebRequest(
            "https://securetoken.googleapis.com/v1/token?key=" + Config.API_KEY,
            {
                "grant_type" => "refresh_token",
                "refresh_token" => Application.Storage.getValue("refreshToken")
            },
            {
                :method => Communications.HTTP_REQUEST_METHOD_POST,
                :headers => {"Content-Type" => Communications.REQUEST_CONTENT_TYPE_URL_ENCODED},
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onToken)
        );
    }

    function onToken(code as Number, data as Dictionary or String or Null) as Void {
        if (code != 200 || !(data instanceof Dictionary)) {
            _busy = false;
            status(code < 0 ? offlineText(code) : "Sign-in failed (" + code + ")");
            return;
        }
        _idToken = data["id_token"] as String;
        var newRefresh = data["refresh_token"];
        if (newRefresh != null) {
            Application.Storage.setValue("refreshToken", newRefresh);
        }
        var ttl = (data["expires_in"] as String).toNumber();
        _idTokenExpiry = Time.now().value() + (ttl == null ? 3600 : ttl) - 60;
        var next = _next;
        _next = null;
        if (next != null) {
            method(next).invoke();
        }
    }

    // ---- Helpers ---------------------------------------------------------

    private function docsUrl() as String {
        return FIRESTORE + Config.PROJECT_ID + "/databases/(default)/documents";
    }

    private function authHeaders() as Dictionary {
        return {
            "Authorization" => "Bearer " + _idToken,
            "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
        };
    }

    private function queue() as Array {
        var q = Application.Storage.getValue("queue");
        return q == null ? [] : q as Array;
    }

    private function isoNow() as String {
        var t = Gregorian.utcInfo(Time.now(), Time.FORMAT_SHORT);
        return Lang.format("$1$-$2$-$3$T$4$:$5$:$6$Z", [
            t.year,
            (t.month as Number).format("%02d"),
            t.day.format("%02d"),
            t.hour.format("%02d"),
            t.min.format("%02d"),
            t.sec.format("%02d")
        ]);
    }

    // Negative codes come from the watch-phone link, not from Firebase.
    private function offlineText(code as Number) as String {
        return "No phone link (" + code + ")\n" + pendingCount() + " set(s) kept on watch";
    }

    private function status(text as String) as Void {
        if (_listener != null) {
            _listener.onStatus(text);
        }
    }
}
