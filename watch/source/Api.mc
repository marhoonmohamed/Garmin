import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;

// Firebase over HTTPS through Garmin Connect Mobile on the phone.
// One request at a time; each caller gets (code, data) back. Negative codes
// mean the watch-phone link failed (e.g. -104 = Bluetooth not connected).
class Api {
    private const FIRESTORE = "https://firestore.googleapis.com/v1/";

    private var _idToken = null;
    private var _expiry = 0;
    private var _queue = [];
    private var _cur = null;
    private var _busy = false;

    // Pairing state
    private var _pairCode = null;
    private var _pairCb = null;

    function initialize() {
    }

    static function isPaired() {
        return Demo.ON || Application.Storage.getValue("refreshToken") != null;
    }

    static function uid() {
        return Application.Storage.getValue("uid");
    }

    // Full document name, e.g. projects/p/databases/(default)/documents/users/u/state/active
    static function docName(path) {
        return "projects/" + Config.PROJECT_ID + "/databases/(default)/documents/" + path;
    }

    static function userPath(rest) {
        return "users/" + uid() + "/" + rest;
    }

    // ---- Requests ----------------------------------------------------------

    function getDoc(path, cb) {
        enqueue([:get, path, cb]);
    }

    // writes: array of {"update" => {...}} / {"delete" => name}
    function commit(writes, cb) {
        enqueue([:commit, writes, cb]);
    }

    function isBusy() {
        return _busy || _queue.size() > 0;
    }

    private function enqueue(req) {
        // Simulator demo build: no network, every request just "fails".
        if (Demo.ON) {
            if (req[2] != null) {
                req[2].invoke(0, null);
            }
            return;
        }
        _queue.add(req);
        next();
    }

    private function next() {
        if (_busy || _queue.size() == 0) {
            return;
        }
        _busy = true;
        _cur = _queue[0];
        _queue = _queue.slice(1, null);
        if (_idToken != null && Time.now().value() < _expiry) {
            send();
        } else {
            refresh();
        }
    }

    private function refresh() {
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
            finish(code, null);
            return;
        }
        _idToken = data["id_token"];
        if (data["refresh_token"] != null) {
            Application.Storage.setValue("refreshToken", data["refresh_token"]);
        }
        var ttl = data["expires_in"] == null ? null : data["expires_in"].toString().toNumber();
        _expiry = Time.now().value() + (ttl == null ? 3600 : ttl) - 60;
        send();
    }

    private function send() {
        var kind = _cur[0];
        var base = FIRESTORE + "projects/" + Config.PROJECT_ID + "/databases/(default)/documents";
        if (kind == :get) {
            Communications.makeWebRequest(
                base + "/" + _cur[1] + "?key=" + Config.API_KEY,
                null,
                {
                    :method => Communications.HTTP_REQUEST_METHOD_GET,
                    :headers => {"Authorization" => "Bearer " + _idToken},
                    :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
                },
                method(:onResponse)
            );
        } else {
            Communications.makeWebRequest(
                base + ":commit?key=" + Config.API_KEY,
                {"writes" => _cur[1]},
                {
                    :method => Communications.HTTP_REQUEST_METHOD_POST,
                    :headers => {
                        "Authorization" => "Bearer " + _idToken,
                        "Content-Type" => Communications.REQUEST_CONTENT_TYPE_JSON
                    },
                    :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
                },
                method(:onResponse)
            );
        }
    }

    function onResponse(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 401 || code == 403) {
            _idToken = null;
        }
        finish(code, data);
    }

    private function finish(code, data) {
        var cb = _cur == null ? null : _cur[2];
        _cur = null;
        _busy = false;
        if (cb != null) {
            cb.invoke(code, data);
        }
        next();
    }

    // ---- Pairing -------------------------------------------------------------

    // cb.invoke(ok as Boolean, message as String)
    function pair(code, cb) {
        _pairCode = code;
        _pairCb = cb;
        Communications.makeWebRequest(
            FIRESTORE + "projects/" + Config.PROJECT_ID + "/databases/(default)/documents/pairing/" + code,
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
            _pairCb.invoke(false, code < 0 ? "No phone link (" + code + ")" : (code == 404 || code == 403 ? "Code not found or expired" : "Pairing failed (" + code + ")"));
            return;
        }
        var f = Fs.decFields(data["fields"]);
        Application.Storage.setValue("refreshToken", f["refreshToken"]);
        Application.Storage.setValue("uid", f["uid"]);
        _idToken = null;
        // Remove the used code (it also expires by itself in 10 minutes).
        commit([{"delete" => docName("pairing/" + _pairCode)}], method(:onPairDeleted));
    }

    function onPairDeleted(code, data) {
        _pairCb.invoke(true, "Paired");
    }

    function unpair() {
        Application.Storage.deleteValue("refreshToken");
        Application.Storage.deleteValue("uid");
        _idToken = null;
    }
}
