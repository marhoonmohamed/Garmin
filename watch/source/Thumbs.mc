import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// Exercise drawings, downloaded from the web app one at a time through the
// phone and kept in memory while the app runs.
class Thumbs {
    private const BASE = "https://lift-log-c9537.web.app/ex/";
    private var _cache = {};
    private var _queue = [];   // keys "drawing@size"
    private var _busy = false;
    private var _cur = null;

    function initialize() {
    }

    // Returns the bitmap, or null while it loads (or if there is none).
    function get(drawing, size) {
        if (drawing == null) {
            return null;
        }
        var key = drawing + "@" + size;
        var b = _cache[key];
        if (b != null) {
            return b instanceof Lang.Boolean ? null : b;
        }
        if (_queue.indexOf(key) < 0 && !key.equals(_cur)) {
            _queue.add(key);
        }
        next();
        return null;
    }

    private function next() {
        if (_busy || _queue.size() == 0) {
            return;
        }
        if (_cache.size() > 16) {
            _cache = {};
        }
        _busy = true;
        _cur = _queue[0];
        _queue = _queue.slice(1, null);
        var at = _cur.find("@");
        var drawing = _cur.substring(0, at);
        var size = _cur.substring(at + 1, _cur.length()).toNumber();
        Communications.makeImageRequest(BASE + drawing + "-0.png", null,
            {:maxWidth => size, :maxHeight => size, :dithering => Communications.IMAGE_DITHERING_NONE},
            method(:onImage));
    }

    function onImage(code as Number, data as WatchUi.BitmapResource or Graphics.BitmapReference or Null) as Void {
        _cache[_cur] = (code == 200 && data != null) ? data : false;
        _cur = null;
        _busy = false;
        WatchUi.requestUpdate();
        next();
    }
}
