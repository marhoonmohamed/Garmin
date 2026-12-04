import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

// Shared look: a title, a hint, and a status line, centred on the round screen.
class StatusView extends WatchUi.View {
    protected var _title as String = "";
    protected var _hint as String = "";
    protected var _status as String = "";

    function initialize() {
        View.initialize();
    }

    function onStatus(text as String) as Void {
        _status = text;
        WatchUi.requestUpdate();
    }

    function onPaired() as Void {
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        dc.setColor(0x36C48F, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.18, Graphics.FONT_MEDIUM, _title, Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.34, Graphics.FONT_TINY, _hint, Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_LT_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.74, Graphics.FONT_XTINY, _status, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

// ---- Pairing screen ------------------------------------------------------

class PairView extends StatusView {
    function initialize() {
        StatusView.initialize();
        _title = "Pair Lift Log";
        _hint = "Tap Show pairing code\nin the web app,\nthen tap here";
        getApp().client.setListener(self);
    }

    function startPairing(code as String) as Void {
        getApp().client.pair(code);
    }

    function onPaired() as Void {
        var v = new MainView();
        WatchUi.switchToView(v, new MainDelegate(v), WatchUi.SLIDE_LEFT);
    }
}

class PairDelegate extends WatchUi.BehaviorDelegate {
    private var _view as PairView;

    function initialize(view as PairView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onTap(evt as ClickEvent) as Boolean {
        return openPicker();
    }

    function onSelect() as Boolean {
        return openPicker();
    }

    private function openPicker() as Boolean {
        var digits = [] as Array<PickerFactory>;
        var defaults = [] as Array<Number>;
        for (var i = 0; i < 6; i++) {
            digits.add(new DigitFactory());
            defaults.add(0);
        }
        var picker = new WatchUi.Picker({
            :title => new WatchUi.Text({
                :text => "Code",
                :color => Graphics.COLOR_WHITE,
                :font => Graphics.FONT_SMALL,
                :locX => WatchUi.LAYOUT_HALIGN_CENTER,
                :locY => WatchUi.LAYOUT_VALIGN_BOTTOM
            }),
            :pattern => digits,
            :defaults => defaults
        });
        WatchUi.pushView(picker, new CodePickerDelegate(_view), WatchUi.SLIDE_UP);
        return true;
    }
}

class DigitFactory extends WatchUi.PickerFactory {
    function initialize() {
        PickerFactory.initialize();
    }

    function getSize() as Number {
        return 10;
    }

    function getValue(index as Number) as Object? {
        return index;
    }

    function getDrawable(index as Number, selected as Boolean) as Drawable? {
        return new WatchUi.Text({
            :text => index.toString(),
            :color => selected ? Graphics.COLOR_WHITE : Graphics.COLOR_LT_GRAY,
            :font => Graphics.FONT_NUMBER_MILD,
            :locX => WatchUi.LAYOUT_HALIGN_CENTER,
            :locY => WatchUi.LAYOUT_VALIGN_CENTER
        });
    }
}

class CodePickerDelegate extends WatchUi.PickerDelegate {
    private var _view as PairView;

    function initialize(view as PairView) {
        PickerDelegate.initialize();
        _view = view;
    }

    function onAccept(values as Array) as Boolean {
        var code = "";
        for (var i = 0; i < values.size(); i++) {
            code += values[i].toString();
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        _view.startPairing(code);
        return true;
    }

    function onCancel() as Boolean {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// ---- Main screen (Phase 0: send a test set) -------------------------------

class MainView extends StatusView {
    private var _retry as Timer.Timer?;

    function initialize() {
        StatusView.initialize();
        _title = "Lift Log";
        _hint = "Tap to send\na test set\n80 kg x 6";
        getApp().client.setListener(self);
    }

    function onShow() as Void {
        var waiting = getApp().client.pendingCount();
        if (waiting > 0) {
            _status = waiting + " set(s) waiting";
            getApp().client.flush();
        }
        // Keep retrying while sets are waiting, e.g. after Bluetooth comes back.
        _retry = new Timer.Timer();
        _retry.start(method(:onRetry), 20000, true);
    }

    function onHide() as Void {
        if (_retry != null) {
            _retry.stop();
            _retry = null;
        }
    }

    function onRetry() as Void {
        if (getApp().client.pendingCount() > 0) {
            getApp().client.flush();
        }
    }

    function sendTestSet() as Void {
        getApp().client.queueTestSet(80.0, 6);
    }
}

class MainDelegate extends WatchUi.BehaviorDelegate {
    private var _view as MainView;

    function initialize(view as MainView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onTap(evt as ClickEvent) as Boolean {
        _view.sendTestSet();
        return true;
    }

    function onSelect() as Boolean {
        _view.sendTestSet();
        return true;
    }

    // Long-press the lower button (menu) to unpair.
    function onMenu() as Boolean {
        getApp().client.unpair();
        var v = new PairView();
        WatchUi.switchToView(v, new PairDelegate(v), WatchUi.SLIDE_RIGHT);
        return true;
    }
}
