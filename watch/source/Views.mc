import Toybox.Application;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.Math;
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
    dc.fillRoundedRectangle(w * 0.24, h * 0.765, w * 0.52, h * 0.12, h * 0.06);
    text(dc, w / 2, h * 0.825, fName(), onFill(color), label);
}

// ---- Start-up: the Lift logo (a barbell) alone for a second ----------------------

// Barbell drawn from the app icon's shapes (512-unit box), scaled to size and centred.
function drawLogo(dc, cx, cy, size, color) {
    var k = size / 512.0;
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    // bar
    dc.fillRectangle(cx - 142 * k, cy - 20 * k, 284 * k, 40 * k);
    // outer plates
    dc.fillRoundedRectangle(cx - 184 * k, cy - 102 * k, 42 * k, 204 * k, 21 * k);
    dc.fillRoundedRectangle(cx + 142 * k, cy - 102 * k, 42 * k, 204 * k, 21 * k);
    // inner plates
    dc.fillRoundedRectangle(cx - 132 * k, cy - 72 * k, 42 * k, 144 * k, 21 * k);
    dc.fillRoundedRectangle(cx + 90 * k, cy - 72 * k, 42 * k, 144 * k, 21 * k);
}

class SplashView extends WatchUi.View {
    private var _timer = null;

    function initialize() {
        View.initialize();
    }

    function onShow() {
        if (_timer == null) {
            var t = new Timer.Timer();
            t.start(method(:onDone), 1000, false);
            _timer = t;
        }
    }

    function onDone() as Void {
        var v = getApp().firstView();
        WatchUi.switchToView(v[0], v[1], WatchUi.SLIDE_IMMEDIATE);
    }

    function onUpdate(dc) {
        clear(dc);
        drawLogo(dc, dc.getWidth() / 2, dc.getHeight() / 2, dc.getWidth() * 0.55, LIME);
    }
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
        buttonLines(dc, LIME, null);  // top = enter code
        text(dc, w / 2, h * 0.2, fTitle(), LIME, "Pair Lift");
        text(dc, w / 2, h * 0.32, fSub(), Graphics.COLOR_WHITE, "On your phone open");
        text(dc, w / 2, h * 0.4, fSub(), Graphics.COLOR_WHITE, "Profile > Settings >");
        text(dc, w / 2, h * 0.48, fSub(), Graphics.COLOR_WHITE, "Pair watch, then tap here");
        text(dc, w / 2, h * 0.64, fSub(), SUBTLE, status);
        bottomButton(dc, "Enter code", LIME);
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
            var v = new HomeView(false);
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

    // stay = opened from "Main Menu" during a workout: don't jump back into it.
    function initialize(stay) {
        View.initialize();
        _opened = stay == true;
        self.stay = stay == true;
    }

    var stay = false;

    // Back to the running workout (it is still underneath when opened from Main Menu).
    function resume() {
        if (stay) {
            WatchUi.popView(WatchUi.SLIDE_LEFT);
        } else {
            openWorkout();
        }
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
        s.fetchLib();
        s.pull(method(:onPulled));
        s.flushOutbox();
        WatchUi.requestUpdate();
    }

    function onPayload(ok) {
        status = Demo.ON ? "Demo routines" : (ok ? "Synced " + clockText() : "Phone not connected");
        WatchUi.requestUpdate();
    }

    function onPulled(result) {
        WatchUi.requestUpdate();
    }

    // Opens straight on "Which gym?" (last used on top). A workout already
    // running shows a Resume button instead.
    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var s = getApp().session;
        clear(dc);
        buttonLines(dc, LIME, Graphics.COLOR_WHITE);  // top = resume / top gym, bottom = leave
        var waiting = s.outboxCount();
        var foot = waiting > 0 ? waiting + " workout(s) waiting to sync" : status;
        if (s.w != null) {
            text(dc, w / 2, h * 0.27, fSub(), LIME, "WORKOUT IN PROGRESS");
            drawFit(dc, w / 2, h * 0.39, s.w["name"], w * 0.74, [fBig(), fTitle()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
            text(dc, w / 2, h * 0.51, fSub(), SUBTLE, fmtTime(s.elapsedSec()));
            text(dc, w / 2, h * 0.6, fSub(), SUBTLE, foot.length() > 0 ? foot : "Hold for Settings");
            bottomButton(dc, "Resume", LIME);
            return;
        }
        text(dc, w / 2, h * 0.17, fTitle(), Graphics.COLOR_WHITE, "Which gym?");
        var o = GymPickView.order();
        for (var i = 0; i < 2; i++) {
            var y = i == 0 ? h * 0.38 : h * 0.62;
            dc.setColor(gymColor(o[i]), Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 0.14, y - h * 0.095, w * 0.72, h * 0.19, h * 0.095);
            text(dc, w / 2, y, fBig(), Graphics.COLOR_BLACK, Session.gymName(o[i]));
        }
        text(dc, w / 2, h * 0.84, fSub(), SUBTLE, foot);
    }
}

function openWorkout() {
    var v = new WorkoutView();
    WatchUi.switchToView(v, new WorkoutDelegate(v), WatchUi.SLIDE_LEFT);
}

function goHome() {
    var v = new HomeView(false);
    WatchUi.switchToView(v, new HomeDelegate(v), WatchUi.SLIDE_RIGHT);
}

// InputDelegate (not BehaviorDelegate): on the Venu a BehaviorDelegate turns
// every screen tap into "select", so taps never reach onTap.
class HomeDelegate extends WatchUi.InputDelegate {
    private var _view;

    function initialize(view) {
        InputDelegate.initialize();
        _view = view;
    }

    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            return onSelect();
        }
        if (k == WatchUi.KEY_MENU) {
            return onMenu();
        }
        return false;
    }

    function onHold(evt) {
        return onMenu();
    }

    function onTap(evt) {
        var xy = evt.getCoordinates();
        var h = System.getDeviceSettings().screenHeight;
        if (getApp().session.w != null) {
            if (xy[1] > h * 0.72) {
                _view.resume();
            }
            return true;
        }
        if (xy[1] > h * 0.27 && xy[1] < h * 0.5) {
            return choose(0);
        }
        if (xy[1] >= h * 0.5 && xy[1] < h * 0.74) {
            return choose(1);
        }
        if (xy[1] >= h * 0.76) {
            _view.refresh();
        }
        return true;
    }

    // Top button: Resume, or the gym on top.
    function onSelect() {
        if (getApp().session.w != null) {
            _view.resume();
            return true;
        }
        return choose(0);
    }

    private var _later = null;

    private function choose(i) {
        var g = GymPickView.order()[i];
        getApp().session.pickGym(g);
        // Open the routine list a moment later, so the same tap can't also
        // land on the first routine and start it.
        var t = new Timer.Timer();
        t.start(method(:openList), 200, false);
        _later = t;
        return true;
    }

    function openList() as Void {
        _later = null;
        openStartMenu(_view);
    }

    // Hold the lower button: settings
    function onMenu() {
        var m = new CardMenu(new MenuTitle("Settings", null), LIME, Graphics.COLOR_WHITE);
        m.addItem(new TextItem(:refresh, "Sync now", LIME));
        m.addItem(new ExItem(:unpair, "Unpair watch", "Pair again with a new code", null, false));
        WatchUi.pushView(m, new CardMenuDelegate(m, new HomeMenuDelegate(_view)), WatchUi.SLIDE_UP);
        return true;
    }
}

// Sitra teal, Salmaniya orange (same as the phone app). Dark text on both.
function gymColor(g) {
    return g != null && g.equals("salmaniya") ? 0xFF9F0A : 0x30C8D6;
}

// Gym name on a pill in the gym's colour, kept inside maxW x maxH.
function drawGymPillIn(dc, x, y, g, font, maxW, maxH) {
    var name = Session.gymName(g);
    var th = dc.getFontHeight(font);
    var ph = th * 1.15;
    if (maxH != null && ph > maxH) {
        ph = maxH;
    }
    var tw = dc.getTextWidthInPixels(name, font) + ph * 1.4;
    if (maxW != null && tw > maxW) {
        tw = maxW;
    }
    dc.setColor(gymColor(g), Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle(x - tw / 2, y - ph / 2, tw, ph, ph / 2);
    dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x, y, font, name, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
}

function drawGymPill(dc, x, y, g, font) {
    drawGymPillIn(dc, x, y, g, font, null, null);
}

// Start menu title: the gym as a coloured pill.
class GymTitle {
    private var _gym;

    function initialize(gym) {
        _gym = gym;
    }

    function drawAt(dc, y0, w, h) {
        drawGymPillIn(dc, w / 2, y0 + h * 0.62, _gym, vf(scrH() * 0.07, true), w * 0.6, h * 0.55);
    }
}

// Start: pick the gym first (the one used last is on top), then its routines.
function openGymPick(view) {
    var v = new GymPickView();
    WatchUi.pushView(v, new GymPickDelegate(view), WatchUi.SLIDE_UP);
}

class GymPickView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    // [first gym, second gym]: last used first.
    static function order() {
        var g = getApp().session.curGym();
        return [g, Session.otherGym(g)];
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        buttonLines(dc, LIME, Graphics.COLOR_WHITE);
        text(dc, w / 2, h * 0.17, fTitle(), Graphics.COLOR_WHITE, "Which gym?");
        var o = order();
        for (var i = 0; i < 2; i++) {
            var y = i == 0 ? h * 0.38 : h * 0.62;
            dc.setColor(gymColor(o[i]), Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 0.14, y - h * 0.095, w * 0.72, h * 0.19, h * 0.095);
            text(dc, w / 2, y, fBig(), Graphics.COLOR_BLACK, Session.gymName(o[i]));
        }
        text(dc, w / 2, h * 0.84, fSub(), SUBTLE, "Last used on top");
    }
}

class GymPickDelegate extends WatchUi.InputDelegate {
    private var _home;

    function initialize(home) {
        InputDelegate.initialize();
        _home = home;
    }

    private function choose(i) {
        var g = GymPickView.order()[i];
        getApp().session.pickGym(g);
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        openStartMenu(_home);
        return true;
    }

    function onTap(evt) {
        var y = evt.getCoordinates()[1];
        var h = System.getDeviceSettings().screenHeight;
        if (y > h * 0.27 && y < h * 0.5) {
            return choose(0);
        }
        if (y >= h * 0.5 && y < h * 0.74) {
            return choose(1);
        }
        return true;
    }

    // Top button: the gym on top. Back: close.
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            return choose(0);
        }
        if (k == WatchUi.KEY_ESC) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return true;
        }
        return false;
    }
}

// The routines of the chosen gym.
function openStartMenu(view) {
    var s = getApp().session;
    var gym = s.curGym();
    var menu = new CardMenu(new GymTitle(gym), LIME, Graphics.COLOR_WHITE);
    if (s.remoteActive() != null) {
        menu.addItem(new ExItem(:join, "Join phone workout", s.remoteActive()["name"], null, false));
    }
    var rs = s.routines();
    var mine = s.routinesAt(gym);
    for (var k = 0; k < mine.size(); k++) {
        var i = mine[k];
        var n = rs[i]["ex"].size();
        menu.addItem(new ExItem(i, rs[i]["name"], n + (n == 1 ? " exercise" : " exercises"), null, false));
    }
    if (mine.size() == 0) {
        menu.addItem(new ExItem(:none, "No routines here", "Add one in the phone app", null, false));
    }
    // Sync with the phone, in its own colour so it doesn't look like a routine.
    menu.addItem(new FillItem(:refresh, "Sync", LIME));
    WatchUi.pushView(menu, new CardMenuDelegate(menu, new HomeMenuDelegate(view)), WatchUi.SLIDE_UP);
}

class HomeMenuDelegate {
    private var _view;

    function initialize(view) {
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
        } else if (id == :style) {
            toggleSetStyle();
        } else if (id == :unpair) {
            app.api.unpair();
            var v = new PairView();
            WatchUi.switchToView(v, new PairDelegate(v), WatchUi.SLIDE_RIGHT);
        }
    }
}

// ============================================================================
// Workout: one set at a time (layout like the Hevy watch app)
// ============================================================================

const KG_STEP = 2.5;

function clockText() {
    var ct = System.getClockTime();
    var h = ct.hour % 12;
    if (h == 0) {
        h = 12;
    }
    return h + ":" + ct.min.format("%02d") + (ct.hour < 12 ? " AM" : " PM");
}

// Picks the biggest font that fits, then shortens the text if needed.
function fitText(dc, s, maxW, fonts) {
    for (var i = 0; i < fonts.size(); i++) {
        if (dc.getTextWidthInPixels(s, fonts[i]) <= maxW) {
            return [fonts[i], s];
        }
    }
    var f = fonts[fonts.size() - 1];
    var t = s;
    while (t.length() > 3 && dc.getTextWidthInPixels(t + "..", f) > maxW) {
        t = t.substring(0, t.length() - 1);
    }
    return [f, t + ".."];
}

// Exercise name at the top of the set screen. Too long for one line: split at a
// space into two lines (the upper one is narrower because the screen is round).
function drawName(dc, name) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var f = bf(Graphics.FONT_TINY);
    if (dc.getTextWidthInPixels(name, f) <= w * 0.72) {
        text(dc, w / 2, h * 0.14, f, Graphics.COLOR_WHITE, name);
        return;
    }
    // Pick the split that keeps the first line shortest while it still fits.
    var best = -1;
    var i = name.length() - 1;
    while (i > 0) {
        if (name.substring(i, i + 1).equals(" ")) {
            var a = name.substring(0, i);
            var b = name.substring(i + 1, name.length());
            if (dc.getTextWidthInPixels(a, f) <= w * 0.56 && dc.getTextWidthInPixels(b, f) <= w * 0.74) {
                best = i;
                break;
            }
        }
        i -= 1;
    }
    if (best < 0) {
        drawFit(dc, w / 2, h * 0.14, name, w * 0.72, [bf(Graphics.FONT_TINY), bf(Graphics.FONT_XTINY)], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        return;
    }
    text(dc, w / 2, h * 0.085, f, Graphics.COLOR_WHITE, name.substring(0, best));
    drawFit(dc, w / 2, h * 0.165, name.substring(best + 1, name.length()), w * 0.74, [f, bf(Graphics.FONT_XTINY)], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
}

function drawFit(dc, x, y, s, maxW, fonts, color, justify) {
    var r = fitText(dc, s, maxW, fonts);
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x, y, r[0], r[1], justify | Graphics.TEXT_JUSTIFY_VCENTER);
}

function drawHeart(dc, x, y, r) {
    dc.setColor(0xFF453A, Graphics.COLOR_TRANSPARENT);
    dc.fillCircle(x - r / 2, y - r / 4, r / 2 + 1);
    dc.fillCircle(x + r / 2, y - r / 4, r / 2 + 1);
    dc.fillPolygon([[x - r - 1, y - r / 6], [x + r + 1, y - r / 6], [x, y + r]]);
}

function drawChevron(dc, x, y, r, left) {
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(5);
    var d = left ? r / 2 : -r / 2;
    dc.drawLine(x + d / 2, y - r / 2, x - d / 2, y);
    dc.drawLine(x - d / 2, y, x + d / 2, y + r / 2);
    dc.setPenWidth(1);
}

function drawCheck(dc, x, y, r) {
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(6);
    dc.drawLine(x - r, y, x - r / 3, y + r * 2 / 3);
    dc.drawLine(x - r / 3, y + r * 2 / 3, x + r, y - r * 2 / 3);
    dc.setPenWidth(1);
}

const INTRO_MS = 1000;  // the exercise picture shows this long, then the sets

// ---- Trial set screen ("New" in Settings) --------------------------------------

const LIME = 0xD4F06A;
const OLIVE = 0x1A1F08;

// ---- Theme: the set screen's look everywhere --------------------------------
// Black background, dark cards (olive when focused), lime for the main action,
// bold condensed text for names and titles, regular grey for small lines.
const CARD = 0x141414;
const SUBTLE = 0x8E8E93;

function splitLines(str) {
    var out = [];
    var rest = str;
    var i = rest.find("\n");
    while (i != null) {
        out.add(rest.substring(0, i));
        rest = rest.substring(i + 1, rest.length());
        i = rest.find("\n");
    }
    out.add(rest);
    return out;
}

var _scrH = 0;  // asked once: the settings call is slow and drawing needs it a lot
function scrH() {
    if (_scrH == 0) {
        _scrH = System.getDeviceSettings().screenHeight;
    }
    return _scrH;
}
function fTitle() { return bf(Graphics.FONT_TINY); }      // screen / menu titles
function fName() { return vf(scrH() * 0.044, true); }    // names, buttons, menu rows
function fSub() { return vf(scrH() * 0.036, false); }    // small grey lines
function fBig() { return bf(Graphics.FONT_MEDIUM); }      // big words / numbers

// The plain coloured line by each physical button (top / bottom right).
// Kept to 16-34 degrees so it sits right of every card. null = no line.
function buttonLines(dc, top, bottom) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var pen = (w * 0.016).toNumber();
    var rad = w / 2 - pen * 1.6;
    dc.setPenWidth(pen);
    if (top != null) {
        dc.setColor(top, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(w / 2, h / 2, rad, Graphics.ARC_COUNTER_CLOCKWISE, 16, 34);
    }
    if (bottom != null) {
        dc.setColor(bottom, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(w / 2, h / 2, rad, Graphics.ARC_COUNTER_CLOCKWISE, -34, -16);
    }
    dc.setPenWidth(1);
}

// Menu foreground with the button lines.
class ButtonLines extends WatchUi.Drawable {
    private var _top;
    private var _bottom;

    function initialize(top, bottom) {
        Drawable.initialize({});
        _top = top;
        _bottom = bottom;
    }

    function draw(dc) {
        buttonLines(dc, _top, _bottom);
    }
}

// Text colour that reads on a filled button.
function onFill(color) {
    return (color == LIME || color == C.GOLD || color == C.GREEN) ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
}
const NEW_BOX_TOP = 0.255;
const NEW_BOX_BOT = 0.71;
const NEW_KG_X0 = 0.16;
const NEW_KG_X1 = 0.493;
const NEW_RP_X0 = 0.507;
const NEW_RP_X1 = 0.84;
const NEW_ARROW_L = 0.083;  // < previous set
const NEW_ARROW_R = 0.917;  // > next set

function newSetStyle() {
    return true;  // the lime set screen is the only one now
}

function toggleSetStyle() {
    Application.Storage.setValue("setStyle", newSetStyle() ? "classic" : "new");
}

// "Incline Chest Press (Machine)" -> ["Incline Chest Press", "Machine"]
function splitName(name) {
    var i = name.find(" (");
    if (i != null && name.substring(name.length() - 1, name.length()).equals(")")) {
        return [name.substring(0, i), name.substring(i + 2, name.length() - 1)];
    }
    return [name, ""];
}

function drawChevronUD(dc, x, y, r, up, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(3);
    var d = up ? -1 : 1;
    dc.drawLine(x - r, y - d * r / 2, x, y + d * r / 2);
    dc.drawLine(x, y + d * r / 2, x + r, y - d * r / 2);
    dc.setPenWidth(1);
}

function drawStopwatch(dc, x, y, r, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(2);
    dc.drawCircle(x, y + r * 0.15, r);
    dc.drawLine(x, y + r * 0.15, x, y - r * 0.45);
    dc.setPenWidth(1);
    dc.fillRectangle(x - r * 0.35, y - r * 1.25, r * 0.7, r * 0.3);
}

// Fonts sized in pixels (scalable fonts on the Venu 4), so this screen can use
// the smaller text of the mock. Falls back to the system fonts.
var _vf = {};
// The app's text font, as on the set screen: bold for names, titles and buttons,
// regular for small secondary text;
// sized to match the watch's built-in font it replaces.
var _bf = {};
function bf(font) {
    var f = _bf[font];
    if (f != null) {
        return f;
    }
    // Same height as the built-in font it replaces.
    var px;
    if (Graphics has :getFontHeight) {
        px = Graphics.getFontHeight(font) * 0.88;
    } else {
        var h = System.getDeviceSettings().screenHeight;
        px = h * (font == Graphics.FONT_XTINY ? 0.094 : (font == Graphics.FONT_TINY ? 0.11
            : (font == Graphics.FONT_SMALL ? 0.13 : (font == Graphics.FONT_MEDIUM ? 0.16 : 0.2))));
    }
    // Like the set screen: names and titles bold, small secondary text regular.
    f = vf(px, font != Graphics.FONT_XTINY);
    // No vector fonts on this watch: keep the built-in one.
    if (!(Graphics has :getVectorFont)) {
        f = font;
    }
    _bf[font] = f;
    return f;
}

function vf(px, bold) {
    var key = px.toNumber() + (bold ? "b" : "r");
    var f = _vf[key];
    if (f != null) {
        return f;
    }
    f = null;
    if (Graphics has :getVectorFont) {
        f = Graphics.getVectorFont({
            :face => bold ? ["RobotoCondensedBold", "RobotoBold", "BionicBold", "RobotoCondensedRegular", "RobotoRegular"]
                          : ["RobotoRegular", "RobotoCondensedRegular", "BionicRegular"],
            :size => px.toNumber()
        });
    }
    if (f == null) {
        f = px > 60 ? Graphics.FONT_NUMBER_MEDIUM : (px > 26 ? Graphics.FONT_TINY : Graphics.FONT_XTINY);
    }
    _vf[key] = f;
    return f;
}

// Text that shrinks (down to 60%) until it fits maxW.
function fitVf(dc, s, maxW, px, bold) {
    var size = px;
    var f = vf(size, bold);
    while (size > px * 0.6 && dc.getTextWidthInPixels(s, f) > maxW) {
        size = size * 0.9;
        f = vf(size, bold);
    }
    return f;
}

// A big card for kg or reps.
function drawCardNew(dc, x0, y0, x1, y1, value, label, selected, done, sub) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var bw = x1 - x0;
    var bh = y1 - y0;
    var rad = w * 0.05;
    dc.setColor(selected ? OLIVE : 0x101010, Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle(x0, y0, bw, bh, rad);
    dc.setPenWidth(3);
    // Done = green border; not done yet = blue (brighter on the selected card).
    dc.setColor(done ? C.GREEN : (selected ? C.BLUE : 0x1F4F8F), Graphics.COLOR_TRANSPARENT);
    dc.drawRoundedRectangle(x0, y0, bw, bh, rad);
    dc.setPenWidth(1);
    var cx = x0 + bw / 2;
    if (selected) {
        drawChevronUD(dc, cx, y0 + bh * 0.1, bw * 0.06, true, LIME);
        drawChevronUD(dc, cx, y0 + bh * 0.9, bw * 0.06, false, LIME);
    }
    var nf = fitVf(dc, value, bw * 0.86, h * 0.27, true);
    dc.setColor(selected ? Graphics.COLOR_WHITE : 0xCFCFCF, Graphics.COLOR_TRANSPARENT);
    dc.drawText(cx, y0 + bh * 0.43, nf, value, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    dc.setColor(selected ? LIME : C.GRAY, Graphics.COLOR_TRANSPARENT);
    var ly = sub == null ? 0.735 : 0.675;
    dc.drawText(cx, y0 + bh * ly, vf(h * 0.045, true), label, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    if (sub != null) {
        // The weight in lb: easy to read, between the label and the lower arrow
        dc.setColor(0xCFCFCF, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y0 + bh * 0.8, fitVf(dc, sub, bw * 0.86, h * 0.062, true), sub, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

// Hint beside a physical button: a coloured arc on the edge (from..to degrees)
// and a small word inside it, right-aligned at (lx, ly).
function edgeHint(dc, from, to, color, label, lx, ly) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var pen = (w * 0.016).toNumber();
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(pen);
    dc.drawArc(w / 2, h / 2, w / 2 - pen * 1.6, Graphics.ARC_COUNTER_CLOCKWISE, from, to);
    dc.setPenWidth(1);
    dc.drawText(w * lx, h * ly, vf(h * 0.037, true), label, Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
}

function drawSetNew(dc, s, e, set, app) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    clear(dc);
    var VC = Graphics.TEXT_JUSTIFY_VCENTER;
    var CJ = Graphics.TEXT_JUSTIFY_CENTER | VC;
    var LJ = Graphics.TEXT_JUSTIFY_LEFT | VC;

    // Clock, name, "Machine ● ● ● Set 1 of 3"
    dc.setColor(0xBDBDBD, Graphics.COLOR_TRANSPARENT);
    dc.drawText(w / 2, h * 0.07, vf(h * 0.048, false), clockText(), CJ);
    var parts = splitName(e["name"]);
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.drawText(w / 2, h * 0.14, fitVf(dc, parts[0], w * 0.76, h * 0.08, true), parts[0], CJ);

    var f = vf(h * 0.046, false);
    var sets = e["sets"];
    var n = sets.size() > 8 ? 0 : sets.size();
    var dotR = h * 0.014;
    var dotGap = dotR * 2.6;
    var lbl = s.setShortLabel();
    var k = lbl.find("/");
    if (k != null) {
        lbl = lbl.substring(0, k) + " of " + lbl.substring(k + 1, lbl.length());
    }
    var eq = parts[1];
    var gap = w * 0.022;
    var dotsW = n == 0 ? 0 : (n - 1) * dotGap + dotR * 2;
    // Left / right exercises: a round L / R badge leads the line.
    var side = s.curSide();
    var bR = h * 0.026;
    var badgeW = side != null ? bR * 2 + gap : 0;
    var total = (eq.length() > 0 ? dc.getTextWidthInPixels(eq, f) + gap : 0) + badgeW + dotsW + gap + dc.getTextWidthInPixels(lbl, f);
    // Keep clear of the LOG hint on the right: drop the equipment if it's too wide.
    if (total > w * 0.4 && eq.length() > 0) {
        total -= dc.getTextWidthInPixels(eq, f) + gap;
        eq = "";
    }
    var x = w / 2 - total / 2;
    var y = h * 0.21;
    dc.setColor(0x8E8E93, Graphics.COLOR_TRANSPARENT);
    if (eq.length() > 0) {
        dc.drawText(x, y, f, eq, LJ);
        x += dc.getTextWidthInPixels(eq, f) + gap;
    }
    if (side != null) {
        var isLeft = side.equals("L");
        dc.setColor(isLeft ? C.BLUE : C.GOLD, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x + bR, y, bR);
        dc.setColor(isLeft ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + bR, y, vf(h * 0.032, true), isLeft ? "L" : "R", CJ);
        x += badgeW;
    }
    for (var j = 0; j < n; j++) {
        var on = sets[j]["done"] == true || j == s.si;
        dc.setColor(on ? LIME : 0x3A3A3C, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x + dotR + j * dotGap, y, dotR);
    }
    x += dotsW + gap;
    dc.setColor(0x8E8E93, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x, y, f, lbl, LJ);

    // Cards
    var kgSel = app.selected == :kg;
    var done = set["done"] == true;
    var reps = set["reps"];
    drawCardNew(dc, w * NEW_KG_X0, h * NEW_BOX_TOP, w * NEW_KG_X1, h * NEW_BOX_BOT, fmtKg(set["kg"]), "KG", kgSel, done,
        set["kg"] == null ? null : fmtKg(round1(set["kg"].toFloat() * LB_PER_KG)) + " lb");
    drawCardNew(dc, w * NEW_RP_X0, h * NEW_BOX_TOP, w * NEW_RP_X1, h * NEW_BOX_BOT, reps == null ? "--" : reps.toString(), "REPS", !kgSel, done, null);
    // < previous set   next set >
    var ay = h * (NEW_BOX_TOP + NEW_BOX_BOT) / 2;
    var ar = w * 0.052;
    dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
    dc.fillCircle(w * NEW_ARROW_L, ay, ar);
    dc.fillCircle(w * NEW_ARROW_R, ay, ar);
    drawChevron(dc, w * NEW_ARROW_L, ay, ar * 0.55, true);
    drawChevron(dc, w * NEW_ARROW_R, ay, ar * 0.55, false);

    // Last time / record
    var setPrs = set["prs"];
    var line;
    var lineColor = 0x9A9AA0;
    if (done && setPrs != null && setPrs.size() > 0) {
        line = "Record: " + setPrs[0] + (setPrs.size() > 1 ? " +" + (setPrs.size() - 1) : "");
        lineColor = C.GOLD;
    } else {
        var p = s.previousFor(e["exerciseId"], s.si);
        if (p == null) {
            line = "No previous";
        } else {
            var same = p[0] != null && set["kg"] != null && p[0].toFloat() == set["kg"].toFloat() && p[1] != null && reps != null && p[1].toNumber() == reps.toNumber();
            line = "Last time · " + fmtKg(p[0]) + " kg × " + (p[1] == null ? "--" : p[1]);
        }
    }
    dc.setColor(lineColor, Graphics.COLOR_TRANSPARENT);
    dc.drawText(w / 2, h * 0.758, fitVf(dc, line, w * 0.66, h * 0.048, true), line, CJ);

    // Heart rate and time since the last set
    var sf = vf(h * 0.054, true);
    var hr = Recorder.heartRate();
    var hrTxt = hr == null ? "--" : hr.toString();
    var resting = app.restTotal > 0;
    var inSet = resting ? fmtTime(app.restLeft()) + " rest" : fmtTime(s.idleSec()) + " in set";
    var iw = h * 0.046;
    var total2 = iw + 8 + dc.getTextWidthInPixels(hrTxt, sf) + w * 0.06 + iw + 8 + dc.getTextWidthInPixels(inSet, sf);
    var x2 = w / 2 - total2 / 2;
    var y2 = h * 0.83;
    drawHeart(dc, x2 + iw / 2, y2, iw * 0.5);
    x2 += iw + 8;
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x2, y2, sf, hrTxt, LJ);
    x2 += dc.getTextWidthInPixels(hrTxt, sf) + w * 0.06;
    drawStopwatch(dc, x2 + iw / 2, y2, iw * 0.45, 0x9A9AA0);
    x2 += iw + 8;
    dc.setColor(resting ? C.BLUE : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.drawText(x2, y2, sf, inSet, LJ);

    // Rest: a ring around the edge that drains (gold for the last 3 seconds)
    if (resting) {
        var left = app.restLeft();
        var frac = left.toFloat() / app.restTotal;
        var pen = (w * 0.014).toNumber();
        var rr = w / 2 - pen / 2 - 1;
        dc.setPenWidth(pen);
        dc.setColor(0x222222, Graphics.COLOR_TRANSPARENT);
        dc.drawCircle(w / 2, h / 2, rr);
        if (frac > 0) {
            dc.setColor(left <= 3 ? C.GOLD : C.BLUE, Graphics.COLOR_TRANSPARENT);
            dc.drawArc(w / 2, h / 2, rr, Graphics.ARC_CLOCKWISE, 90, 90 - (360 * frac).toNumber());
        }
        dc.setPenWidth(1);
    }


    // What the two buttons do: top logs the set (undoes a done one, or finishes
    // when everything is done), bottom opens the exercise list.
    var allDone = done && s.allDone();
    edgeHint(dc, 22, 44, allDone ? C.GREEN : LIME, allDone ? "FINISH" : (done ? "UNDO" : "LOG"), 0.8, 0.205);
    edgeHint(dc, -44, -22, Graphics.COLOR_WHITE, "LIST", 0.82, 0.805);
}

class WorkoutView extends WatchUi.View {
    private var _introId = null;  // exercise whose picture is on screen
    private var _introAt = 0;     // when it appeared (System.getTimer ms)

    function initialize() {
        View.initialize();
    }

    function onShow() {
        var app = getApp();
        app.screen = :workout;
        _introId = null;  // coming back to this screen restarts the 1 second
        if (app.session.w != null) {
            app.session.recorder.start(app.session.w["name"]);
        }
        if (app.session.groupNames().size() == 0) {
            app.session.fetchLib();
        }
    }

    function onHide() {
        if (getApp().screen == :workout) {
            getApp().screen = null;
        }
    }

    // True when the current exercise hasn't been introduced yet.
    static function needsIntro() {
        var e = getApp().session.curEx();
        if (e == null || e["id"].equals(getApp().introShown)) {
            return false;
        }
        // Already started (a set done): no name screen.
        var sets = e["sets"];
        for (var j = 0; j < sets.size(); j++) {
            if (sets[j]["done"] == true) {
                return false;
            }
        }
        return true;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var app = getApp();
        var s = app.session;
        // The start flow can leave the screen marked as home; this view is on screen.
        app.screen = :workout;
        clear(dc);
        if (s.w == null) {
            text(dc, w / 2, h / 2, fTitle(), Graphics.COLOR_WHITE, "Workout ended");
            return;
        }

        // Clock at the bottom (the list is on the bottom button, so no list button on top)
        if (!needsIntro()) {
            text(dc, w / 2, h * 0.925, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, clockText());
        }

        var e = s.curEx();
        var set = s.curSet();
        if (e == null || set == null) {
            text(dc, w / 2, h * 0.44, fTitle(), Graphics.COLOR_WHITE, "No exercises");
            text(dc, w / 2, h * 0.54, fSub(), SUBTLE, "Press LIST, then Add Exercise");
            return;
        }
        // Picture screen for a new exercise: 1 second, then straight to the sets.
        if (needsIntro()) {
            var now = System.getTimer();
            if (!e["id"].equals(_introId)) {
                _introId = e["id"];
                _introAt = now;
            }
            var left = INTRO_MS - (now - _introAt);
            if (left > 0) {
                drawIntro(dc, e);
                return;
            }
            app.introShown = e["id"];
            onUpdate(dc);
            return;
        }

        // Trial layout (Settings > Set screen): big cards, lime accent.
        if (newSetStyle()) {
            drawSetNew(dc, s, e, set, app);
            return;
        }

        // Exercise name: one line, or two lines using the space at the top
        drawName(dc, e["name"]);

        // Set 1/3   heart 75   0:42
        var f = bf(Graphics.FONT_XTINY);
        var setTxt = s.setShortLabel();
        var hr = Recorder.heartRate();
        var hrTxt = hr == null ? "--" : hr.toString();
        var timeTxt = fmtTime(s.elapsedSec());
        var gap = 18;
        var heartW = 22;
        var total = dc.getTextWidthInPixels(setTxt, f) + gap + heartW + 6 + dc.getTextWidthInPixels(hrTxt, f) + gap + dc.getTextWidthInPixels(timeTxt, f);
        var x = w / 2 - total / 2;
        var y = h * 0.24;
        dc.setColor(C.GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, f, setTxt, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        x += dc.getTextWidthInPixels(setTxt, f) + gap;
        drawHeart(dc, x + heartW / 2, y, 10);
        x += heartW + 6;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, f, hrTxt, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        x += dc.getTextWidthInPixels(hrTxt, f) + gap;
        dc.setColor(C.GRAY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, f, timeTxt, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        // Kg and Reps boxes with - and + under each
        var kgSel = app.selected == :kg;
        var done = set["done"] == true;
        text(dc, w * 0.28, h * 0.305, bf(Graphics.FONT_XTINY), kgSel ? C.BLUE : Graphics.COLOR_WHITE, "Kg");
        text(dc, w * 0.72, h * 0.305, bf(Graphics.FONT_XTINY), kgSel ? Graphics.COLOR_WHITE : C.BLUE, "Reps");
        // Left / right exercises: which side this set is
        var side = s.curSide();
        if (side != null) {
            var isLeft = side.equals("L");
            dc.setColor(isLeft ? C.BLUE : C.GOLD, Graphics.COLOR_TRANSPARENT);
            // Small round L / R badge
            var r = h * 0.042;
            dc.fillCircle(w / 2, h * 0.3, r);
            text(dc, w / 2, h * 0.3, bf(Graphics.FONT_TINY), isLeft ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, isLeft ? "L" : "R");
        }
        var reps = set["reps"];
        drawBox(dc, w * 0.1, h * 0.335, w * 0.46, h * 0.525, fmtKg(set["kg"]), kgSel, done);
        drawBox(dc, w * 0.54, h * 0.335, w * 0.9, h * 0.525, reps == null ? "--" : reps.toString(), !kgSel, done);
        var py = h * 0.585;
        var pr = w * 0.05;
        var xs = [0.19, 0.37, 0.63, 0.81];
        for (var k = 0; k < 4; k++) {
            dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(w * xs[k], py, pr);
            drawPlusMinus(dc, w * xs[k], py, pr * 0.5, k % 2 == 1);
        }

        // Previous
        var p = s.previousFor(e["exerciseId"], s.si);
        var prevTxt = p == null ? "No previous" : "Previous: " + fmtKg(p[0]) + " kg x " + (p[1] == null ? "--" : p[1]);
        // A set that beat a record says so here, with a small trophy.
        var setPrs = set["prs"];
        if (set["done"] == true && setPrs != null && setPrs.size() > 0) {
            var u = h * 0.022;
            drawTrophy(dc, w * 0.16, h * 0.66, u, C.GOLD);
            drawFit(dc, w / 2 + u, h * 0.66, "Record: " + setPrs[0] + (setPrs.size() > 1 ? " +" + (setPrs.size() - 1) : ""),
                w * 0.66, [bf(Graphics.FONT_XTINY)], C.GOLD, Graphics.TEXT_JUSTIFY_CENTER);
        } else {
            drawFit(dc, w / 2, h * 0.66, prevTxt, w * 0.8, [bf(Graphics.FONT_XTINY)], C.GRAY, Graphics.TEXT_JUSTIFY_CENTER);
        }

        // < done >
        var by = h * 0.78;
        var r = w * 0.075;
        dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(w * 0.265, by, r);
        dc.fillCircle(w * 0.735, by, r);
        drawChevron(dc, w * 0.265, by, r * 0.6, true);
        drawChevron(dc, w * 0.735, by, r * 0.6, false);
        var finishNow = done && s.allDone();
        dc.setColor(done ? C.GREEN : C.BLUE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w * 0.37, by - r, w * 0.26, r * 2, r);
        if (finishNow) {
            text(dc, w / 2, by, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, "Finish");
        } else {
            drawCheck(dc, w / 2, by, r * 0.45);
        }
    }

    // New exercise: name and sets (no picture), with < Start > like the set screen.
    // New exercise: just its name for a moment, then the sets.
    private function drawIntro(dc, e) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var parts = splitName(e["name"]);
        var CJ = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var two = parts[1].length() > 0;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, two ? h * 0.45 : h / 2, fitVf(dc, parts[0], w * 0.84, h * 0.1, true), parts[0], CJ);
        if (two) {
            dc.setColor(C.GRAY, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h * 0.56, fitVf(dc, parts[1], w * 0.7, h * 0.06, false), parts[1], CJ);
        }
    }

    private function drawBox(dc, x0, y0, x1, y1, cur, selected, done) {
        var bw = x1 - x0;
        var bh = y1 - y0;
        var rad = bh * 0.22;
        // A done set keeps a black box with a green border.
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x0, y0, bw, bh, rad);
        dc.setPenWidth(done ? 4 : 3);
        dc.setColor(done ? C.GREEN : (selected ? C.BLUE : 0x3A3A3C), Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x0, y0, bw, bh, rad);
        dc.setPenWidth(1);
        var r = fitText(dc, cur, bw - 16, [Graphics.FONT_NUMBER_MILD, bf(Graphics.FONT_LARGE), bf(Graphics.FONT_MEDIUM)]);
        dc.setColor(selected && !done ? C.BLUE : Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x0 + bw / 2, y0 + bh / 2, r[0], r[1], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

function drawPlusMinus(dc, x, y, r, plus) {
    dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
    dc.fillRectangle(x - r, y - 2, r * 2, 4);
    if (plus) {
        dc.fillRectangle(x - 2, y - r, 4, r * 2);
    }
}

// One step up or down for kg (2.5) or reps (1), with a short buzz.
function stepValue(isKg, dir) {
    stepValueBuzz(isKg, dir, true);
}

function stepValueBuzz(isKg, dir, buzz) {
    var s = getApp().session;
    var set = s.curSet();
    if (set == null) {
        return;
    }
    if (isKg) {
        var v = set["kg"] == null ? 20.0 : set["kg"].toFloat() + dir * KG_STEP;
        s.setKg(v < 0 ? 0.0 : v);
    } else {
        var n = set["reps"] == null ? 8 : set["reps"].toNumber() + dir;
        s.setReps(n < 0 ? 0 : n);
    }
    if (buzz) {
        vibrate(25, 1);
    }
    WatchUi.requestUpdate();
}

class WorkoutDelegate extends WatchUi.InputDelegate {
    private var _view;

    function initialize(view) {
        InputDelegate.initialize();
        _view = view;
    }

    // Holding - or + keeps stepping until you let go.
    private var _repeat = null;
    private var _repIsKg = true;
    private var _repDir = 1;
    private var _repCount = 0;

    function onHold(evt) {
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        var w = dev.screenWidth;
        var h = dev.screenHeight;
        if (WorkoutView.needsIntro() || getApp().session.curSet() == null) {
            return false;
        }
        if (newSetStyle()) {
            // Trial layout: hold the top / bottom of the selected card to keep stepping.
            var f = (xy[1].toFloat() / h - NEW_BOX_TOP) / (NEW_BOX_BOT - NEW_BOX_TOP);
            var isKg = xy[0] < w / 2;
            if (xy[0] < w * (NEW_ARROW_L + 0.07) || xy[0] > w * (NEW_ARROW_R - 0.07) || f < 0 || f > 1 || (f >= 0.28 && f <= 0.72) || (getApp().selected == :kg) != isKg) {
                return false;
            }
            _repIsKg = isKg;
            _repDir = f < 0.28 ? 1 : -1;
            stepValue(_repIsKg, _repDir);
            stopRepeat();
            _repCount = 0;
            var t2 = new Timer.Timer();
            t2.start(method(:onRepeat), 150, true);
            _repeat = t2;
            return true;
        }
        if (xy[1] >= h * 0.54 && xy[1] < h * 0.63) {
            var fx = xy[0].toFloat() / w;
            _repIsKg = fx < 0.5;
            _repDir = (_repIsKg ? fx > 0.28 : fx > 0.72) ? 1 : -1;
            getApp().selected = _repIsKg ? :kg : :reps;
            stepValue(_repIsKg, _repDir);
            stopRepeat();
            _repCount = 0;
            var t = new Timer.Timer();
            t.start(method(:onRepeat), 150, true);
            _repeat = t;
            return true;
        }
        return false;
    }

    function onRelease(evt) {
        stopRepeat();
        return false;
    }

    function onRepeat() as Void {
        _repCount += 1;
        // Safety stop in case the release is missed (about 6 seconds).
        if (_repCount > 40) {
            stopRepeat();
            return;
        }
        stepValueBuzz(_repIsKg, _repDir, _repCount % 4 == 0);
    }

    private function stopRepeat() {
        var t = _repeat;
        if (t != null) {
            (t as Timer.Timer).stop();
            _repeat = null;
        }
    }

    function onTap(evt) {
        stopRepeat();
        var xy = evt.getCoordinates();
        var x = xy[0];
        var y = xy[1];
        var app = getApp();
        var s = app.session;
        if (s.w == null) {
            goHome();
            return true;
        }
        var dev = System.getDeviceSettings();
        var w = dev.screenWidth;
        var h = dev.screenHeight;
        if (y < h * 0.13) {
            openOverview(false);
            return true;
        }
        if (s.curSet() == null) {
            return true;
        }
        if (WorkoutView.needsIntro()) {
            // Name only on screen: any tap skips to the sets.
            app.introShown = s.curEx()["id"];
            WatchUi.requestUpdate();
            return true;
        }
        if (newSetStyle()) {
            return tapNew(x, y, w, h);
        }
        // Kg / Reps boxes: a tap opens the number pad for that box
        if (y > h * 0.3 && y < h * 0.54) {
            app.selected = x < w / 2 ? :kg : :reps;
            var kv = new KeypadView(app.selected == :kg);
            WatchUi.pushView(kv, new KeypadDelegate(kv), WatchUi.SLIDE_UP);
            return true;
        }
        // - and + buttons
        if (y >= h * 0.54 && y < h * 0.63) {
            var fx = x.toFloat() / w;
            var isKg = fx < 0.5;
            app.selected = isKg ? :kg : :reps;
            var plus = isKg ? fx > 0.28 : fx > 0.72;
            stepValue(isKg, plus ? 1 : -1);
            return true;
        }
        // < done >
        if (y > h * 0.68 && y < h * 0.88) {
            if (x < w * 0.35) {
                s.prevSet();
            } else if (x > w * 0.65) {
                s.nextSet();
            } else {
                tick();
            }
            WatchUi.requestUpdate();
        }
        return true;
    }

    // Swipe down (from the top) opens the exercise list, like pulling down a
    // menu. Left/right do nothing: sets change only with the arrows.
    function onSwipe(evt) {
        stopRepeat();
        var d = evt.getDirection();
        if (newSetStyle() && !WorkoutView.needsIntro() && getApp().session.curSet() != null) {
            // Trial layout: up/down changes the selected number, left/right moves between sets.
            var isKg = getApp().selected == :kg;
            if (d == WatchUi.SWIPE_UP) {
                stepValue(isKg, 1);
            } else if (d == WatchUi.SWIPE_DOWN) {
                stepValue(isKg, -1);
            } else if (d == WatchUi.SWIPE_LEFT) {
                getApp().session.nextSet();
                WatchUi.requestUpdate();
            } else if (d == WatchUi.SWIPE_RIGHT) {
                getApp().session.prevSet();
                WatchUi.requestUpdate();
            }
            return true;
        }
        if (d == WatchUi.SWIPE_DOWN) {
            openOverview(false);
        }
        return true;
    }

    // Trial layout taps: a card selects it; on the selected card the top part is +,
    // the bottom part is -, the middle opens the number pad.
    private function tapNew(x, y, w, h) {
        var app = getApp();
        if (y < h * NEW_BOX_TOP || y > h * NEW_BOX_BOT) {
            return true;
        }
        // < and > on either side: previous / next set
        if (x < w * (NEW_ARROW_L + 0.07)) {
            app.session.prevSet();
            WatchUi.requestUpdate();
            return true;
        }
        if (x > w * (NEW_ARROW_R - 0.07)) {
            app.session.nextSet();
            WatchUi.requestUpdate();
            return true;
        }
        var isKg = x < w / 2;
        var want = isKg ? :kg : :reps;
        if (app.selected != want) {
            app.selected = want;
            WatchUi.requestUpdate();
            return true;
        }
        var f = (y.toFloat() / h - NEW_BOX_TOP) / (NEW_BOX_BOT - NEW_BOX_TOP);
        if (f < 0.28) {
            stepValue(isKg, 1);
        } else if (f > 0.72) {
            stepValue(isKg, -1);
        } else {
            var kv = new KeypadView(isKg);
            WatchUi.pushView(kv, new KeypadDelegate(kv), WatchUi.SLIDE_UP);
        }
        return true;
    }

    // Top button: tick the set (or start the exercise). Back: exercise list,
    // so a workout isn't closed by accident.
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            if (WorkoutView.needsIntro()) {
                getApp().introShown = getApp().session.curEx()["id"];
                WatchUi.requestUpdate();
            } else {
                tick();
            }
            return true;
        }
        if (k == WatchUi.KEY_ESC || k == WatchUi.KEY_MENU) {
            openOverview(false);
            return true;
        }
        return false;
    }

    function tick() {
        var s = getApp().session;
        if (s.w == null) {
            goHome();
            return true;
        }
        if (s.allDone() && s.curSet() != null && s.curSet()["done"] == true) {
            openConfirm(:finish, false);
            return true;
        }
        // Rest time from the exercise; none set = 2:00.
        var restFor = s.curEx() == null ? null : s.curEx()["restSeconds"];
        if (restFor == null || restFor <= 0) {
            restFor = 120;
        }
        var exBefore = s.ei;
        var wasDone = s.curSet() != null && s.curSet()["done"] == true;
        // Left side done: go straight to the right side; rest comes after it.
        var leftFirst = false;
        var e0 = s.curEx();
        if (!wasDone && e0 != null && Session.isSide(s.curSet(), "L") && s.si + 1 < e0["sets"].size()) {
            var nx = e0["sets"][s.si + 1];
            leftFirst = Session.isSide(nx, "R") && nx["done"] != true;
        }
        var prs = s.completeSet();
        var rec = !wasDone && prs.size() > 0;
        if (wasDone) {
            // Undo: the set isn't done any more, so its rest stops too.
            getApp().stopRest();
        }
        if (!wasDone && s.allDone()) {
            // That was the last set: offer to finish right away.
            vibrate(rec ? 600 : 200, rec ? 2 : 1);
            WatchUi.requestUpdate();
            if (rec) {
                showRecord(prs, :finish);
            } else {
                openConfirm(:finish, false);
            }
            return true;
        }
        if (!wasDone && leftFirst) {
            // Trial layout: the rest ring runs after every side too. Classic: none until the right side.
            if (newSetStyle()) {
                getApp().startRest(restFor, prs);
            } else {
                getApp().stopRest();
            }
            getApp().selected = :reps;
            vibrate(rec ? 600 : 80, rec ? 2 : 1);
            WatchUi.requestUpdate();
            if (rec) {
                showRecord(prs, :back);
            }
            return true;
        }
        if (!wasDone) {
            getApp().selected = :reps;
            getApp().restNewEx = s.ei != exBefore;
            getApp().startRest(restFor, prs);
            vibrate(rec ? 600 : 80, rec ? 2 : 1);
            if (newSetStyle()) {
                // Trial layout: no rest screen, the rest runs as a ring around the next set.
                if (rec) {
                    showRecord(prs, :back);
                }
            } else if (rec) {
                // The record shows for a second, then the rest timer.
                showRecord(prs, :rest);
            } else {
                WatchUi.pushView(new RestView(), new RestDelegate(), WatchUi.SLIDE_UP);
            }
        }
        WatchUi.requestUpdate();
        return true;
    }

}

// ---- Exercise list ---------------------------------------------------------------

class MenuTitle {
    private var _title;
    private var _sub;

    function initialize(title, sub) {
        _title = title;
        _sub = sub;
    }

    function drawAt(dc, y0, w, h) {
        var s = getApp().session;
        // :tight = title sits low, right above the first row (workout list).
        var tight = _sub == :tight;
        var sub = tight ? null : (_sub == :elapsed ? (s.w == null ? "" : fmtTime(s.elapsedSec())) : _sub);
        drawFit(dc, w / 2, y0 + h * (tight ? 0.62 : (sub == null ? 0.6 : 0.5)), _title, w * 0.6, [fTitle()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        if (sub != null) {
            drawFit(dc, w / 2, y0 + h * 0.78, sub, w * 0.62, [fSub()], SUBTLE, Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}

// A card: drawing in a white circle, name, and a small line under it.
class ExItem extends CardItem {
    private var _name;
    private var _sub;
    private var _drawing;
    private var _current;
    var sets = null;  // workout list: set progress drawn as dots, like the set screen

    function initialize(id, name, sub, drawing, current) {
        CardItem.initialize(id);
        _name = name;
        _sub = sub;
        _drawing = drawing;
        _current = current;
    }

    function drawAt(dc, y0, w, h, focused) {
        // Wide card (most of the screen) so long names fit.
        var x0 = w * 0.12;
        var cw = w * 0.75;
        var rad = (h - 8) * 0.3;
        if (sets != null) {
            drawExRow(dc, x0, y0 + 4, cw, h - 8, _name, sets, _current, focused);
            return;
        }
        dc.setColor(focused ? OLIVE : CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x0, y0 + 4, cw, h - 8, rad);
        if (_current) {
            dc.setPenWidth(3);
            dc.setColor(C.BLUE, Graphics.COLOR_TRANSPARENT);
            dc.drawRoundedRectangle(x0, y0 + 4, cw, h - 8, rad);
            dc.setPenWidth(1);
        }
        var cy = y0 + h / 2;
        var tx = x0 + rad * 0.8;
        var maxW = x0 + cw - tx - rad * 0.6;
        if (_sub == null) {
            drawFit(dc, tx, cy, _name, maxW, [vf(scrH() * 0.088, true), vf(scrH() * 0.072, true), vf(scrH() * 0.06, true), fName()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_LEFT);
            return;
        }
        drawFit(dc, tx, cy - h * 0.16, _name, maxW, [vf(scrH() * 0.088, true), vf(scrH() * 0.072, true), vf(scrH() * 0.06, true), fName()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_LEFT);
        drawFit(dc, tx, cy + h * 0.22, _sub, maxW, [vf(scrH() * 0.062, false), vf(scrH() * 0.05, false), vf(scrH() * 0.042, false)], SUBTLE, Graphics.TEXT_JUSTIFY_LEFT);
    }
}

// A pill filled with a colour (white text), for actions that aren't routines.
class FillItem extends CardItem {
    private var _label;
    private var _color;

    function initialize(id, label, color) {
        CardItem.initialize(id);
        _label = label;
        _color = color;
    }

    function drawAt(dc, y0, w, h, focused) {
        var ph = (h - 8) * 0.75;
        dc.setColor(_color, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w * 0.25, y0 + (h - ph) / 2, w * 0.5, ph, ph / 2);
        if (focused) {
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(3);
            dc.drawRoundedRectangle(w * 0.25, y0 + (h - ph) / 2, w * 0.5, ph, ph / 2);
            dc.setPenWidth(1);
        }
        text(dc, w / 2, y0 + h / 2, fName(), onFill(_color), _label);
    }
}

class TextItem extends CardItem {
    private var _label;
    private var _color;

    function initialize(id, label, color) {
        CardItem.initialize(id);
        _label = label;
        _color = color;
    }

    function drawAt(dc, y0, w, h, focused) {
        if (_color == null) {
            // Section label, small caps in grey like the set screen's hints
            dc.setColor(SUBTLE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, y0 + h * 0.62, vf(scrH() * 0.042, true), _label.toUpper(), Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        dc.setColor(focused ? OLIVE : CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w * 0.12, y0 + 4, w * 0.75, h - 8, (h - 8) * 0.3);
        drawFit(dc, w * 0.495, y0 + h / 2, _label, w * 0.66, [fName()], _color, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

// ---- Our own menu screen ----------------------------------------------------------
// Garmin's menus never pass the top button to the app on the Venu, so every
// menu is this view instead: a title, card rows, the button lines, and both
// buttons working. Tap a row = choose it. Top button = the focused row (or the
// row set with setTop). Bottom button = handler.onBack() if it has one, else close.

const CM_TITLE = 0.3;   // title height, as a fraction of the screen height

class CardItem {
    var id;

    function initialize(i) {
        id = i;
    }

    function getId() {
        return id;
    }

    function drawAt(dc, y0, w, h, focused) {
    }
}

class CardMenu extends WatchUi.View {
    var title;
    var items = [];
    var focus = 0;
    var scroll = 0.0;          // fraction of the screen height scrolled
    var topLine;
    var bottomLine;
    var ring = null;           // a ring round the edge (stop menu), with gaps for the lines
    var topId = null;          // the top button always picks this row
    var mover = null;          // weak reference to the DragScroll that moves this list
    private var _rows = new RowCache();

    function initialize(t, top, bottom) {
        View.initialize();
        title = t;
        topLine = top;
        bottomLine = bottom;
    }

    function addItem(it) {
        items.add(it);
    }

    function setFocus(i) {
        focus = i;
        follow();
    }

    function setTop(id) {
        topId = id;
        focus = topIndex();
    }

    function topIndex() {
        if (topId != null) {
            for (var i = 0; i < items.size(); i++) {
                if (items[i].getId() == topId) {
                    return i;
                }
            }
        }
        return focus;
    }

    function rowH() {
        return itemHeight().toFloat() / scrH();
    }

    function maxScroll() {
        var m = CM_TITLE + items.size() * rowH() + 0.1 - 1.0;
        return m > 0 ? m : 0.0;
    }

    // Keep the focused row in the middle of the screen when we can.
    function follow() {
        var c = CM_TITLE + (focus + 0.5) * rowH() - 0.5;
        var m = maxScroll();
        scroll = c < 0 ? 0.0 : (c > m ? m : c);
    }

    // Dragged: the chosen row runs from the first (top) to the last (bottom).
    function onScrolled() {
        var m = maxScroll();
        if (topId == null && m > 0) {
            focus = (scroll / m * (items.size() - 1) + 0.5).toNumber();
        }
    }

    // Swipe: move the focus one row (or just scroll when the top button is fixed).
    function move(d) {
        if (topId == null) {
            var f = focus + d;
            if (f >= 0 && f < items.size()) {
                focus = f;
            }
            follow();
        } else {
            scroll += d * rowH();
            var m = maxScroll();
            scroll = scroll < 0 ? 0.0 : (scroll > m ? m : scroll);
        }
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        stepList(mover);
        clear(dc);
        var off = (scroll * h).toNumber();
        if (title != null) {
            title.drawAt(dc, -off, w, h * CM_TITLE);
        }
        var ih = itemHeight();
        for (var i = 0; i < items.size(); i++) {
            var y = (h * CM_TITLE).toNumber() + i * ih - off;
            if (y > h || y + ih < 0) {
                continue;
            }
            _rows.draw(dc, i * 2 + (i == focus ? 1 : 0), 0, y, w, ih, self);
        }
        if (ring != null) {
            ringWithGaps(dc, ring);
        }
        buttonLines(dc, topLine, bottomLine);
    }

    // For RowCache: key = row * 2, + 1 when it is the chosen one.
    function drawRow(dc, key, x, y) {
        items[key / 2].drawAt(dc, y, scrH(), itemHeight(), key % 2 == 1);
    }

    function onHide() {
        stopList(mover);
        _rows.clear();
    }

    // Row under a screen point (fraction of the height), or null.
    function hit(fy) {
        var y = fy + scroll - CM_TITLE;
        if (y < 0) {
            return null;
        }
        var i = (y / rowH()).toNumber();
        return i < items.size() ? i : null;
    }
}

// The stop menu's ring, open where the two button lines sit.
function ringWithGaps(dc, color) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var pen = (w * 0.028).toNumber();
    var r = w / 2 - pen;
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(pen);
    dc.drawArc(w / 2, h / 2, r, Graphics.ARC_COUNTER_CLOCKWISE, 38, 322);
    dc.drawArc(w / 2, h / 2, r, Graphics.ARC_COUNTER_CLOCKWISE, 348, 12);
    dc.setPenWidth(1);
}

// Finger scrolling for our own lists: the list follows the finger, and keeps
// gliding for a moment when the finger leaves the screen while still moving.
// The position is worked out from the clock each time the view draws, so it moves
// as often as the watch can draw. The view needs `scroll`, `mover` and maxScroll(),
// and calls stepList(mover) first in onUpdate; onScrolled() is called if it has one.
const GLIDE_SEC = 0.45;      // how long a glide lasts (bigger = further)
const GLIDE_MAX = 5.0;       // fastest glide, in screen heights per second
const FOLLOW_SEC = 0.03;     // evens out the steps between touch events

// Moves the list for this frame. Returns true while it is still moving.
function stepList(mover) {
    var m = mover == null ? null : mover.get();
    if (m == null) {
        return false;
    }
    m.step();
    return m.moving();
}

function stopList(mover) {
    var m = mover == null ? null : mover.get();
    if (m != null) {
        m.stop();
    }
}

class DragScroll {
    var from = 0.0;          // scroll when the finger went down
    var pull = 0.0;          // how far the finger went, + = up
    private var _v;
    private var _target = 0.0;   // where the list is heading
    private var _startY = null;
    private var _lastY = 0.0;
    private var _lastT = 0;
    private var _stepT = null;   // when the list last moved; null = at rest
    private var _speed = 0.0;    // screen heights per second, + = down the list
    private var _gliding = false;
    private var _moved = false;
    private var _endT = null;    // when the last drag ended
    private var _timer = null;

    function initialize(v) {
        _v = v;
        v.mover = weak();  // weak: the view and this one must not keep each other alive
    }

    // Returns true when the finger has just left the screen after a real drag.
    function onDrag(evt) {
        var t = evt.getType();
        var y = evt.getCoordinates()[1].toFloat() / scrH();
        var now = System.getTimer();
        if (t == WatchUi.DRAG_TYPE_START) {
            if (_gliding) {
                _endT = now;    // touching a gliding list only stops it
            }
            stop();
            _startY = y;
            _lastY = y;
            _lastT = now;
            _speed = 0.0;
            _moved = false;
            from = _v.scroll;
            pull = 0.0;
            return false;
        }
        if (_startY == null) {
            return false;
        }
        var dt = now - _lastT;
        var dy = _lastY - y;
        if (dy != 0 && dt > 0) {
            var sp = dy * 1000.0 / dt;
            _speed = _speed == 0.0 ? sp : _speed * 0.4 + sp * 0.6;
            _lastY = y;
            _lastT = now;
        } else if (dt > 150) {
            _speed = 0.0;    // the finger rested before leaving: no glide
        }
        pull = _startY - y;
        if (pull.abs() > 0.03) {
            _moved = true;   // no longer a tap
        }
        _target = clamp(from + pull);
        if (t == WatchUi.DRAG_TYPE_STOP) {
            _startY = null;
            if (_moved) {
                _endT = now;
                if (_speed > GLIDE_MAX) { _speed = GLIDE_MAX; }
                if (_speed < -GLIDE_MAX) { _speed = -GLIDE_MAX; }
                _gliding = _speed.abs() >= 0.25;
            }
        }
        run();
        return t == WatchUi.DRAG_TYPE_STOP && _moved;
    }

    // Was this swipe already handled as a drag?
    function tookSwipe() {
        return _moved && (_startY != null || justEnded());
    }

    // A tap that only ends a drag, or stops a gliding list, opens nothing.
    function tookTap() {
        if (_gliding) {
            stop();
            return true;
        }
        return justEnded();
    }

    function stop() {
        _gliding = false;
        _target = _v.scroll;
        rest();
    }

    function moving() {
        return _stepT != null;
    }

    // Moves the list on to where it should be now.
    function step() {
        if (_stepT == null) {
            return;
        }
        var now = System.getTimer();
        var dt = (now - _stepT) / 1000.0;
        _stepT = now;
        if (dt > 0.2) { dt = 0.2; }
        if (_gliding) {
            var to = _target + _speed * dt;
            _target = clamp(to);
            _speed = _speed * (1.0 - dt / GLIDE_SEC);
            if (_target != to || _speed.abs() < 0.08) {
                _gliding = false;
            }
        }
        var left = _target - _v.scroll;
        if (left.abs() < 0.001) {
            _v.scroll = _target;
            if (!_gliding) {
                rest();
            }
        } else {
            _v.scroll = _v.scroll + left * dt / (dt + FOLLOW_SEC);
        }
        if (_v has :onScrolled) {
            _v.onScrolled();
        }
        if (_stepT != null) {
            WatchUi.requestUpdate();  // the next frame, as soon as the watch can
        }
    }

    function onTick() as Void {
        WatchUi.requestUpdate();
    }

    private function justEnded() {
        return _endT != null && System.getTimer() - _endT < 200;
    }

    private function clamp(sc) {
        var m = _v.maxScroll();
        return sc < 0 ? 0.0 : (sc > m ? m : sc);
    }

    // Starts drawing frames, with a timer behind it in case one is skipped.
    private function run() {
        if (_stepT == null) {
            _stepT = System.getTimer() - 30;  // so the first frame already moves
        }
        if (_timer == null) {
            try {
                var t = new Timer.Timer();
                t.start(method(:onTick), 50, true);
                _timer = t;
            } catch (e) {
                _timer = null;  // only a few timers at once: carry on without
            }
        }
        WatchUi.requestUpdate();
    }

    private function rest() {
        _stepT = null;
        if (_timer != null) {
            (_timer as Timer.Timer).stop();
            _timer = null;
        }
    }
}

// Rows drawn once and kept as pictures, so scrolling only slides pictures
// instead of drawing all the text and shapes again for every frame.
const ROWS_KEPT = 8;

class RowCache {
    private var _bmp = {};    // row key -> picture
    private var _used = {};   // row key -> when it was last on screen
    private var _n = 0;
    private var _off = false; // no memory for pictures: rows are drawn directly

    function clear() {
        _bmp = {};
        _used = {};
    }

    // Draws row `key` at x, y. owner.drawRow(dc, key, x, y) does the real drawing.
    function draw(dc, key, x, y, w, h, owner) {
        _n += 1;
        var b = _bmp[key];
        if (b == null && !_off) {
            b = make(key, w, h, owner);
        }
        if (b == null) {
            owner.drawRow(dc, key, x, y);
            return;
        }
        _used[key] = _n;
        dc.drawBitmap(x, y, b);
    }

    private function make(key, w, h, owner) {
        if (!(Graphics has :createBufferedBitmap)) {
            _off = true;
            return null;
        }
        if (_bmp.size() >= ROWS_KEPT) {
            dropOldest();
        }
        try {
            var b = Graphics.createBufferedBitmap({:width => w, :height => h}).get();
            if (b == null) {
                _off = true;
                return null;
            }
            var d = (b as Graphics.BufferedBitmap).getDc();
            $.clear(d);
            owner.drawRow(d, key, 0, 0);
            _bmp[key] = b;
            return b;
        } catch (e) {
            _off = true;
            clear();
            return null;
        }
    }

    private function dropOldest() {
        var keys = _used.keys();
        var old = null;
        for (var i = 0; i < keys.size(); i++) {
            if (old == null || _used[keys[i]] < _used[old]) {
                old = keys[i];
            }
        }
        if (old != null) {
            _bmp.remove(old);
            _used.remove(old);
        }
    }
}

class CardMenuDelegate extends WatchUi.InputDelegate {
    private var _m;
    private var _h;
    private var _drag;

    function initialize(m, h) {
        InputDelegate.initialize();
        _m = m;
        _h = h;
        _drag = new DragScroll(m);
    }

    private function pick(i) {
        _drag.stop();
        if (i != null && i >= 0 && i < _m.items.size()) {
            _h.onSelect(_m.items[i]);
        }
    }

    private function back() {
        _drag.stop();
        if (_h has :onBack) {
            _h.onBack();
        } else {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        }
    }

    function onTap(evt) {
        if (_drag.tookTap()) {
            return true;
        }
        var fy = evt.getCoordinates()[1].toFloat() / scrH();
        var i = _m.hit(fy);
        if (i != null) {
            if (_m.topId == null) {
                _m.focus = i;
            }
            pick(i);
        }
        return true;
    }

    function onDrag(evt) {
        _drag.onDrag(evt);
        return true;
    }

    function onSwipe(evt) {
        var d = evt.getDirection();
        if ((d == WatchUi.SWIPE_UP || d == WatchUi.SWIPE_DOWN) && _drag.tookSwipe()) {
            return true;
        }
        if (d == WatchUi.SWIPE_UP) {
            _m.move(1);
        } else if (d == WatchUi.SWIPE_DOWN) {
            _m.move(-1);
        } else if (d == WatchUi.SWIPE_RIGHT) {
            back();
            return true;
        }
        WatchUi.requestUpdate();
        return true;
    }

    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            pick(_m.topIndex());
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            back();
            return true;
        }
        return false;
    }
}

function itemHeight() {
    return (scrH() * 0.23).toNumber();
}

function showMenu(view, handler, replace) {
    var delegate = new CardMenuDelegate(view, handler);
    if (replace) {
        WatchUi.switchToView(view, delegate, WatchUi.SLIDE_IMMEDIATE);
    } else {
        WatchUi.pushView(view, delegate, WatchUi.SLIDE_UP);
    }
}


// One exercise row of the LIST: dark card, bold name, set dots on the right,
// green when finished, blue border on the chosen one.
function drawExRow(dc, x0, y0, cw, ch, name, sets, current, focused) {
    var sh = scrH();
    var rad = ch * 0.3;
    var n = sets.size();
    var d = 0;
    for (var j = 0; j < n; j++) {
        if (sets[j]["done"] == true) {
            d += 1;
        }
    }
    var fin = n > 0 && d == n;
    dc.setColor(focused ? OLIVE : 0x101010, Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle(x0, y0, cw, ch, rad);
    if (fin || current) {
        dc.setPenWidth(3);
        dc.setColor(fin ? C.GREEN : C.BLUE, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(x0, y0, cw, ch, rad);
        dc.setPenWidth(1);
    }
    var cy = y0 + ch / 2;
    var tx = x0 + rad * 0.8;
    // Name big on top; the equipment in brackets small and grey under it.
    var parts = splitName(name);
    var two = parts[1].length() > 0;
    var ny = two ? cy - ch * 0.17 : cy;
    var dotR = sh * 0.014;
    var dotGap = dotR * 2.6;
    var nd = n <= 8 ? n : 0;
    var dotsW = nd == 0 ? 0 : (nd - 1) * dotGap + dotR * 2;
    var xr = x0 + cw - rad * 0.7 - dotR;
    var maxW = xr + dotR - dotsW - sh * 0.03 - tx;
    drawFit(dc, tx, ny, parts[0], maxW, [vf(sh * 0.066, true), vf(sh * 0.056, true), vf(sh * 0.048, true)], fin ? C.GREEN : Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_LEFT);
    if (two) {
        drawFit(dc, tx, cy + ch * 0.22, parts[1], xr + dotR - tx, [vf(sh * 0.046, false), vf(sh * 0.038, false)], SUBTLE, Graphics.TEXT_JUSTIFY_LEFT);
    }
    for (var j = 0; j < nd; j++) {
        dc.setColor(sets[j]["done"] == true ? (fin ? C.GREEN : LIME) : 0x3A3A3C, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(xr - (nd - 1 - j) * dotGap, ny, dotR);
    }
}


function openOverview(replace) {
    var s = getApp().session;
    if (s.w == null) {
        goHome();
        return;
    }
    var v = new ExListView();
    if (replace) {
        WatchUi.switchToView(v, new ExListDelegate(v), WatchUi.SLIDE_IMMEDIATE);
    } else {
        WatchUi.pushView(v, new ExListDelegate(v), WatchUi.SLIDE_UP);
    }
}

// The LIST as our own screen (a Garmin menu doesn't pass the top button on):
// title, one row per exercise, ACTIONS at the end. Swipe to scroll, tap a row
// to choose it, tap the chosen row (or press the top button) to open it,
// bottom button = End Workout menu.
const LIST_TOP = 0.27;   // first row, as a fraction of the screen height
const LIST_ROW = 0.2;    // row pitch

class ExListView extends WatchUi.View {
    var scroll = 0.0;    // fraction of the screen height scrolled
    var mover = null;    // weak reference to the DragScroll that moves this list
    private var _rows = new RowCache();
    private var _sig = null;  // what the kept rows show

    function initialize() {
        View.initialize();
        // Start with the chosen exercise in view.
        var ei = getApp().session.ei;
        var y = LIST_TOP + ei * LIST_ROW;
        if (y + LIST_ROW > 0.8) {
            scroll = y + LIST_ROW - 0.8;
        }
    }

    function maxScroll() {
        var n = getApp().session.exercises().size();
        var bottom = LIST_TOP + n * LIST_ROW + 0.16;  // ACTIONS line
        var m = bottom - 0.9;
        return m > 0 ? m : 0.0;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var s = getApp().session;
        var moving = stepList(mover);
        clear(dc);
        if (s.w == null) {
            return;
        }
        if (_sig == null || !moving) {
            // Something ticked, chosen or changed by the phone: draw the rows again.
            var sig = signature();
            if (!sig.equals(_sig)) {
                _rows.clear();
                _sig = sig;
            }
        }
        var off = (scroll * h).toNumber();
        drawFit(dc, w / 2, h * 0.17 - off, s.w["name"], w * 0.6, [fTitle()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        var exs = s.exercises();
        for (var i = 0; i < exs.size(); i++) {
            var y = (h * (LIST_TOP + i * LIST_ROW)).toNumber() - off;
            if (y > h || y + h * LIST_ROW < 0) {
                continue;
            }
            _rows.draw(dc, i, (w * 0.12).toNumber() - 2, y + 2, (w * 0.75).toNumber() + 4, (h * LIST_ROW).toNumber() - 4, self);
        }
        var ay = h * (LIST_TOP + exs.size() * LIST_ROW + 0.06) - off;
        dc.setColor(SUBTLE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, ay, vf(h * 0.042, true), "ACTIONS", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        drawChevronUD(dc, w / 2, ay + h * 0.05, w * 0.03, false, SUBTLE);
        buttonLines(dc, LIME, RED);  // top = open the chosen exercise, bottom = End Workout menu
    }

    // For RowCache: row i, with 2 px round it for the border.
    function drawRow(dc, i, x, y) {
        var s = getApp().session;
        var exs = s.exercises();
        var h = scrH();
        if (i < exs.size()) {
            drawExRow(dc, x + 2, y + 2, (h * 0.75).toNumber(), (h * LIST_ROW).toNumber() - 8, exs[i]["name"], exs[i]["sets"], i == s.ei, false);
        }
    }

    // Everything the rows show, in one string.
    private function signature() {
        var s = getApp().session;
        var exs = s.exercises();
        var out = "" + s.ei;
        for (var i = 0; i < exs.size(); i++) {
            out += "|" + exs[i]["name"];
            var sets = exs[i]["sets"];
            for (var j = 0; j < sets.size(); j++) {
                out += sets[j]["done"] == true ? "1" : "0";
            }
        }
        return out;
    }

    function onHide() {
        stopList(mover);
        _rows.clear();
    }

    // Row under a screen point: exercise index, :actions, or null.
    function hit(fy) {
        var n = getApp().session.exercises().size();
        var y = fy + scroll - LIST_TOP;
        if (y < 0) {
            return null;
        }
        var i = (y / LIST_ROW).toNumber();
        if (i < n) {
            return i;
        }
        return :actions;
    }
}

class ExListDelegate extends WatchUi.InputDelegate {
    private var _v;
    private var _drag;

    function initialize(v) {
        InputDelegate.initialize();
        _v = v;
        _drag = new DragScroll(v);
    }

    function onTap(evt) {
        if (_drag.tookTap()) {
            return true;  // the finger moved, or stopped the glide: not a choice
        }
        var xy = evt.getCoordinates();
        var fy = xy[1].toFloat() / System.getDeviceSettings().screenHeight;
        var r = _v.hit(fy);
        var s = getApp().session;
        if (r == :actions) {
            openActions();
        } else if (r != null) {
            if (r == s.ei) {
                WatchUi.popView(WatchUi.SLIDE_DOWN);  // chosen one again: open it
            } else {
                s.goToExercise(r);                    // first tap: choose it
                getApp().selected = :reps;            // a new exercise opens on reps
                WatchUi.requestUpdate();
            }
        }
        return true;
    }

    // The list follows the finger. Pulling up when it was already at the end
    // opens the actions panel.
    function onDrag(evt) {
        if (_drag.onDrag(evt) && _drag.pull > 0.1 && _drag.from >= _v.maxScroll() - 0.001) {
            _drag.stop();
            openActions();
        }
        return true;
    }

    function onSwipe(evt) {
        var d = evt.getDirection();
        var m = _v.maxScroll();
        if (_drag.tookSwipe()) {
            return true;
        }
        if (d == WatchUi.SWIPE_UP) {
            if (_v.scroll >= m - 0.001) {
                openActions();                        // past the end: the actions panel
                return true;
            }
            _v.scroll += 0.45;
            if (_v.scroll > m) { _v.scroll = m; }
        } else if (d == WatchUi.SWIPE_DOWN) {
            _v.scroll -= 0.45;
            if (_v.scroll < 0) { _v.scroll = 0.0; }
        }
        WatchUi.requestUpdate();
        return true;
    }

    // Top button: back to the chosen exercise. Bottom: End Workout menu.
    function onKey(evt) {
        _drag.stop();
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            openStopMenu(true);
            return true;
        }
        return false;
    }
}


// Sub-menus replace each other, so Back always returns to the exercise list.
class SubMenuDelegate {
    function initialize() {
    }

    function onBack() {
        openOverview(true);
    }
}

// mode :replace (exercise index i) or :add
function openPicker(mode, i, entries, title, withOther) {
    var s = getApp().session;
    var menu = new CardMenu(new MenuTitle(title, withOther ? "Same muscles" : null), LIME, Graphics.COLOR_WHITE);
    for (var k = 0; k < entries.size(); k++) {
        var e = entries[k];
        var p = s.previousFor(e[0], 0);
        var sub = p == null ? null : "Last: " + fmtKg(p[0]) + " kg x " + (p[1] == null ? "--" : p[1]);
        menu.addItem(new ExItem(k, e[1], sub, e.size() > 2 && e[2].length() > 0 ? e[2] : null, false));
    }
    if (withOther) {
        menu.addItem(new TextItem(:other, "Other exercise", LIME));
    }
    if (entries.size() == 0 && !withOther) {
        menu.addItem(new TextItem(:none, "Open the phone app to load exercises", C.GRAY));
    }
    showMenu(menu, new PickerMenuDelegate(mode, i, entries), true);
}

class PickerMenuDelegate extends SubMenuDelegate {
    private var _mode;
    private var _i;
    private var _entries;

    function initialize(mode, i, entries) {
        SubMenuDelegate.initialize();
        _mode = mode;
        _i = i;
        _entries = entries;
    }

    function onSelect(item) {
        var id = item.getId();
        var s = getApp().session;
        if (id instanceof Number) {
            var e = _entries[id];
            if (_mode == :replace) {
                s.replaceExercise(_i, e[0], e[1]);
            } else {
                s.addExercise(e[0], e[1]);
            }
            vibrate(60, 1);
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        } else if (id == :other) {
            openGroups(_mode, _i);
        }
    }
}

function openGroups(mode, i) {
    var s = getApp().session;
    var names = s.groupNames();
    var m = new CardMenu(new MenuTitle("Muscle", null), LIME, Graphics.COLOR_WHITE);
    for (var k = 0; k < names.size(); k++) {
        m.addItem(new TextItem(names[k], names[k], Graphics.COLOR_WHITE));
    }
    if (names.size() == 0) {
        s.fetchLib();
        m.addItem(new ExItem(:none, "Loading...", "Try again in a moment", null, false));
    }
    showMenu(m, new GroupsDelegate(mode, i), true);
}

class GroupsDelegate extends SubMenuDelegate {
    private var _mode;
    private var _i;

    function initialize(mode, i) {
        SubMenuDelegate.initialize();
        _mode = mode;
        _i = i;
    }

    function onSelect(item) {
        var id = item.getId();
        if (id instanceof String) {
            openPicker(_mode, _i, getApp().session.groupEntries(id), id, false);
        } else {
            openGroups(_mode, _i);
        }
    }
}

// ---- Finish / discard ------------------------------------------------------------

// ---- Garmin-style stop flow ----------------------------------------------------
// Like the watch's own workouts: a stop menu (Resume / Save / Discard) with a
// red ring, a "Discard?" screen answered with the side buttons (top = yes,
// bottom = back), then a "Discarding" / "Saving" ring and a green done ring.

const RED = 0xFF453A;
const TOP_DEG = 35;     // where the top button sits on the round screen
const BOTTOM_DEG = -35; // and the bottom button

// A ring around the screen edge: sweep degrees clockwise from 12 o'clock.
function drawRing(dc, color, sweep) {
    var w = dc.getWidth();
    var h = dc.getHeight();
    var pen = (w * 0.028).toNumber();
    var r = w / 2 - pen;
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(pen);
    if (sweep >= 360) {
        dc.drawCircle(w / 2, h / 2, r);
    } else if (sweep > 0) {
        dc.drawArc(w / 2, h / 2, r, Graphics.ARC_CLOCKWISE, 90, 90 - sweep);
    }
    dc.setPenWidth(1);
}

// Point at angle deg (0 = 3 o'clock, counter-clockwise) and radius frac of the half width.
function edgePt(dc, deg, frac) {
    var a = Math.toRadians(deg);
    var r = dc.getWidth() / 2 * frac;
    return [dc.getWidth() / 2 + r * Math.cos(a), dc.getHeight() / 2 - r * Math.sin(a)];
}

// A short coloured mark on the edge beside a physical button.
function buttonMark(dc, deg, color) {
    var w = dc.getWidth();
    var pen = (w * 0.022).toNumber();
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(pen);
    dc.drawArc(w / 2, dc.getHeight() / 2, w / 2 - pen, Graphics.ARC_COUNTER_CLOCKWISE, deg - 9, deg + 9);
    dc.setPenWidth(1);
}

// Small icons, centred on x, y with size u (about the icon's half width).
function iconTrash(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRectangle(x - u, y - u * 0.75, u * 2, u * 0.3);           // lid
    dc.fillRectangle(x - u * 0.35, y - u * 1.0, u * 0.7, u * 0.3);   // handle
    dc.fillPolygon([[x - u * 0.8, y - u * 0.35], [x + u * 0.8, y - u * 0.35],
                    [x + u * 0.62, y + u], [x - u * 0.62, y + u]]);  // bin
}

function iconBack(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    var pen = (u * 0.3).toNumber();
    if (pen < 2) { pen = 2; }
    dc.setPenWidth(pen);
    // hook: down from the top right, then left to the arrow head
    dc.drawLine(x + u * 0.7, y - u * 0.9, x + u * 0.7, y + u * 0.3);
    dc.drawLine(x + u * 0.7, y + u * 0.3, x - u * 0.3, y + u * 0.3);
    dc.setPenWidth(1);
    dc.fillPolygon([[x - u, y + u * 0.3], [x - u * 0.2, y - u * 0.35], [x - u * 0.2, y + u * 0.95]]);
}

function iconPlay(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillPolygon([[x - u * 0.55, y - u * 0.8], [x + u * 0.85, y], [x - u * 0.55, y + u * 0.8]]);
}

function iconSave(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRectangle(x - u * 0.2, y - u, u * 0.4, u * 0.9);
    dc.fillPolygon([[x - u * 0.65, y - u * 0.2], [x + u * 0.65, y - u * 0.2], [x, y + u * 0.5]]);
    dc.fillRectangle(x - u * 0.85, y + u * 0.7, u * 1.7, u * 0.25);
}

function iconExit(dc, x, y, u, color) {
    // pause bars: the workout waits for you
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRectangle(x - u * 0.6, y - u * 0.75, u * 0.4, u * 1.5);
    dc.fillRectangle(x + u * 0.2, y - u * 0.75, u * 0.4, u * 1.5);
}

function drawIcon(dc, icon, x, y, u, color) {
    if (icon == :play) { iconPlay(dc, x, y, u, color); }
    else if (icon == :save) { iconSave(dc, x, y, u, color); }
    else if (icon == :trash) { iconTrash(dc, x, y, u, color); }
    else if (icon == :back) { iconBack(dc, x, y, u, color); }
    else if (icon == :exit) { iconExit(dc, x, y, u, color); }
    else if (icon == :check) {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth((u * 0.4).toNumber() < 2 ? 2 : (u * 0.4).toNumber());
        dc.drawLine(x - u * 0.8, y, x - u * 0.25, y + u * 0.6);
        dc.drawLine(x - u * 0.25, y + u * 0.6, x + u * 0.85, y - u * 0.6);
        dc.setPenWidth(1);
    }
    else if (icon == :cross) {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth((u * 0.4).toNumber() < 2 ? 2 : (u * 0.4).toNumber());
        dc.drawLine(x - u * 0.65, y - u * 0.65, x + u * 0.65, y + u * 0.65);
        dc.drawLine(x - u * 0.65, y + u * 0.65, x + u * 0.65, y - u * 0.65);
        dc.setPenWidth(1);
    }
}

// A pill row with a round icon badge on the left, like Garmin's menus.
class PillItem extends CardItem {
    private var _label;
    private var _icon;
    private var _color;

    function initialize(id, label, icon, color) {
        CardItem.initialize(id);
        _label = label;
        _icon = icon;
        _color = color;
    }

    function drawAt(dc, y0, w, h, focused) {
        var ph = h - 10;
        var x0 = w * 0.12;
        var cy = y0 + h / 2;
        dc.setColor(focused ? OLIVE : CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x0, y0 + 5, w * 0.75, ph, ph / 2);
        var br = ph * 0.34;
        var bx = x0 + ph / 2;
        dc.setColor(_color, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(bx, cy, br);
        drawIcon(dc, _icon, bx, cy, br * 0.5, onFill(_color));
        drawFit(dc, bx + br + w * 0.04, cy, _label, w * 0.87 - (bx + br + w * 0.04) - ph * 0.3,
            [fTitle(), fName()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_LEFT);
    }
}

// Top of the stop menu: how many sets are left (or "ALL SETS DONE") and the time.
class StopTitle {
    function initialize() {
    }

    function drawAt(dc, y0, w, h) {
        var s = getApp().session;
        if (s.w == null) {
            return;
        }
        var left = 0;
        var exs = s.exercises();
        for (var i = 0; i < exs.size(); i++) {
            var sets = exs[i]["sets"];
            var todo = [];
            for (var j = 0; j < sets.size(); j++) {
                if (sets[j]["done"] != true) {
                    todo.add(sets[j]);
                }
            }
            left += Session.pairCount(todo);
        }
        var label = left == 0 ? "ALL SETS DONE" : (left + (left == 1 ? " SET LEFT" : " SETS LEFT"));
        text(dc, w / 2, y0 + h * 0.5, vf(scrH() * 0.034, true), left == 0 ? C.GREEN : LIME, label);
        text(dc, w / 2, y0 + h * 0.78, fBig(), Graphics.COLOR_WHITE, fmtTime(s.elapsedSec()));
    }
}

class RingFg extends WatchUi.Drawable {
    private var _color;

    function initialize(color) {
        Drawable.initialize({});
        _color = color;
    }

    function draw(dc) {
        drawRing(dc, _color, 360);
    }
}

function openStopMenu(replace) {
    var s = getApp().session;
    if (s.w == null) {
        goHome();
        return;
    }
    // Top button = Resume, bottom button = Save (asks "Save workout?" first).
    var m = new CardMenu(new StopTitle(), LIME, C.GREEN);
    m.addItem(new PillItem(:resume, "Resume", :play, LIME));
    m.addItem(new PillItem(:save, "Save", :save, C.GREEN));
    m.addItem(new PillItem(:leave, "Resume Later", :exit, C.DARK));
    m.addItem(new PillItem(:discard, "Discard", :trash, RED));
    m.setTop(:resume);
    showMenu(m, new StopDelegate(), replace);
}

// Kept for the older call sites: finish = stop menu, discard = Discard? screen.
function openConfirm(what, replace) {
    if (what == :finish) {
        openStopMenu(replace);
    } else {
        var v = new ConfirmView(:discard);
        if (replace) {
            WatchUi.switchToView(v, new ConfirmViewDelegate(v), WatchUi.SLIDE_IMMEDIATE);
        } else {
            WatchUi.pushView(v, new ConfirmViewDelegate(v), WatchUi.SLIDE_UP);
        }
    }
}

// "Save workout?" with the side buttons, like Discard?.
function askSave() {
    var v = new ConfirmView(:save);
    WatchUi.switchToView(v, new ConfirmViewDelegate(v), WatchUi.SLIDE_LEFT);
}

// After "Save workout?": ask about the routine if it changed, then save.
function saveWorkout() {
    var change = getApp().session.routineChangeText();
    if (change != null) {
        // Same look as the stop menu: title with what changed, pill rows with icons.
        var m = new CardMenu(new MenuTitle("Update routine?", change), LIME, Graphics.COLOR_WHITE);
        m.addItem(new PillItem(:update, "Update", :check, LIME));
        m.addItem(new PillItem(:keep, "Keep as is", :cross, C.DARK));
        WatchUi.switchToView(m, new CardMenuDelegate(m, new RoutineUpdateDelegate()), WatchUi.SLIDE_LEFT);
        return;
    }
    finishWorkout(false);
}

class StopDelegate {
    function initialize() {
    }

    // Bottom button: Save, after "Save workout?".
    function onBack() {
        askSave();
    }

    function onSelect(item) {
        var id = item.getId();
        if (id == :resume) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        } else if (id == :save) {
            askSave();
        } else if (id == :leave) {
            // Back to the watch face. The workout is kept: open Lift and tap Resume.
            System.exit();
        } else if (id == :discard) {
            var v = new ConfirmView(:discard);
            WatchUi.switchToView(v, new ConfirmViewDelegate(v), WatchUi.SLIDE_LEFT);
        }
    }
}

// "Discard?" answered with the buttons: top (red trash) = yes, bottom (arrow) = back.
class ConfirmView extends WatchUi.View {
    var what;

    function initialize(w) {
        View.initialize();
        what = w;
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        var save = what == :save;
        text(dc, w / 2, h * 0.46, fBig(), Graphics.COLOR_WHITE, save ? "Save workout?" : "Discard?");
        text(dc, w / 2, h * 0.6, fSub(), SUBTLE, save ? "This ends the workout" : "This workout won't be saved");
        // Button hints like the set screen's LOG / LIST
        if (save) {
            edgeHint(dc, 22, 44, C.GREEN, "SAVE", 0.8, 0.205);
        } else {
            edgeHint(dc, 22, 44, RED, "DISCARD", 0.8, 0.205);
        }
        edgeHint(dc, -44, -22, Graphics.COLOR_WHITE, "BACK", 0.82, 0.805);
    }
}

class ConfirmViewDelegate extends WatchUi.InputDelegate {
    private var _v;

    function initialize(v) {
        InputDelegate.initialize();
        _v = v;
    }

    function yes() {
        if (_v.what == :save) {
            saveWorkout();
            return;
        }
        WatchUi.switchToView(new ProgressView(:discard, false), new BusyDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }

    function no() {
        // Back to the stop menu, like Garmin.
        openStopMenu(true);
    }

    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            yes();
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            no();
            return true;
        }
        return false;
    }

    // Tapping the icons works too.
    function onTap(evt) {
        var xy = evt.getCoordinates();
        var w = System.getDeviceSettings().screenWidth;
        var h = System.getDeviceSettings().screenHeight;
        if (xy[0] > w * 0.6 && xy[1] < h * 0.45) {
            yes();
        } else if (xy[0] > w * 0.6 && xy[1] > h * 0.55) {
            no();
        }
        return true;
    }

    function onSwipe(evt) {
        if (evt.getDirection() == WatchUi.SWIPE_RIGHT) {
            no();
            return true;
        }
        return false;
    }
}

// "Saving" / "Discarding" with a ring filling the edge, then the result.
const PROGRESS_MS = 1200;

class ProgressView extends WatchUi.View {
    private var _what;
    private var _update;
    private var _t0 = 0;
    private var _timer = null;
    private var _ran = false;
    private var _over = false;
    private var _sum = null;

    function initialize(what, updateRoutine) {
        View.initialize();
        _what = what;
        _update = updateRoutine;
    }

    function onShow() {
        getApp().screen = :progress;
        if (_timer == null && !_over) {
            _t0 = System.getTimer();
            var t = new Timer.Timer();
            t.start(method(:onTick), 50, true);
            _timer = t;
        }
    }

    function onHide() {
        stopTimer();
    }

    private function stopTimer() {
        var t = _timer;
        if (t != null) {
            (t as Timer.Timer).stop();
            _timer = null;
        }
    }

    function onTick() as Void {
        if (!_ran) {
            _ran = true;
            var s = getApp().session;
            if (_what == :discard) {
                s.discard();
            } else {
                _sum = {
                    "name" => s.w["name"],
                    "time" => s.elapsedSec(),
                    "sets" => s.doneCount(),
                    "volume" => s.volume().toNumber()
                };
                s.finish(_update);
            }
        }
        if (System.getTimer() - _t0 >= PROGRESS_MS) {
            _over = true;
            stopTimer();
            if (_what == :discard) {
                vibrate(200, 1);
                var r = new ResultView("Workout\nDiscarded");
                WatchUi.switchToView(r, new ResultDelegate(), WatchUi.SLIDE_IMMEDIATE);
            } else {
                vibrate(300, 1);
                WatchUi.switchToView(new DoneView(_sum), new DoneDelegate(), WatchUi.SLIDE_IMMEDIATE);
            }
            return;
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        var f = (System.getTimer() - _t0).toFloat() / PROGRESS_MS;
        if (f > 1) { f = 1.0; }
        drawRing(dc, _what == :discard ? RED : C.GREEN, (f * 360).toNumber());
        text(dc, w / 2, h / 2, fTitle(), Graphics.COLOR_WHITE, _what == :discard ? "Discarding" : "Saving");
    }
}

// Green ring + message, then home after 2 s (or on any press).
class ResultView extends WatchUi.View {
    private var _msg;
    private var _timer = null;

    function initialize(msg) {
        View.initialize();
        _msg = msg;
    }

    function onShow() {
        getApp().screen = :progress;
        var t = new Timer.Timer();
        t.start(method(:onDone), 2000, false);
        _timer = t;
    }

    function onHide() {
        var t = _timer;
        if (t != null) {
            (t as Timer.Timer).stop();
            _timer = null;
        }
    }

    function onDone() as Void {
        _timer = null;
        goHome();
    }

    function onUpdate(dc) {
        clear(dc);
        drawRing(dc, C.GREEN, 360);
        var w = dc.getWidth();
        var h = dc.getHeight();
        var lines = splitLines(_msg);
        for (var i = 0; i < lines.size(); i++) {
            text(dc, w / 2, h * (0.5 + (i - (lines.size() - 1) / 2.0) * 0.09), fTitle(), Graphics.COLOR_WHITE, lines[i]);
        }
    }
}

// Ignores every press while saving or discarding.
class BusyDelegate extends WatchUi.InputDelegate {
    function initialize() {
        InputDelegate.initialize();
    }

    function onKey(evt) {
        return true;
    }

    function onTap(evt) {
        return true;
    }

    function onSwipe(evt) {
        return true;
    }
}

class ResultDelegate extends WatchUi.InputDelegate {
    function initialize() {
        InputDelegate.initialize();
    }

    function onKey(evt) {
        goHome();
        return true;
    }

    function onTap(evt) {
        goHome();
        return true;
    }
}

class RoutineUpdateDelegate {
    function initialize() {
    }

    // Update = save and change the routine. Keep as is = back to the stop menu.
    function onSelect(item) {
        if (item.getId() == :update) {
            finishWorkout(true);
        } else {
            openStopMenu(true);
        }
    }

    function onBack() {
        openStopMenu(true);
    }
}

function finishWorkout(updateRoutine) {
    WatchUi.switchToView(new ProgressView(:save, updateRoutine), new BusyDelegate(), WatchUi.SLIDE_IMMEDIATE);
}

// ---- New record: a trophy for one second, then on to what's next --------------

function showRecord(prs, next) {
    var v = new RecordView(prs, next);
    WatchUi.pushView(v, new BusyDelegate(), WatchUi.SLIDE_IMMEDIATE);
}

function drawTrophy(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    // cup
    dc.fillPolygon([[x - u, y - u], [x + u, y - u], [x + u * 0.8, y - u * 0.2], [x + u * 0.35, y + u * 0.35],
                    [x - u * 0.35, y + u * 0.35], [x - u * 0.8, y - u * 0.2]]);
    // handles
    var pen = (u * 0.18).toNumber();
    if (pen < 2) { pen = 2; }
    dc.setPenWidth(pen);
    dc.drawArc(x - u, y - u * 0.55, u * 0.4, Graphics.ARC_COUNTER_CLOCKWISE, 90, 270);
    dc.drawArc(x + u, y - u * 0.55, u * 0.4, Graphics.ARC_CLOCKWISE, 90, 270);
    dc.setPenWidth(1);
    // stem and base
    dc.fillRectangle(x - u * 0.15, y + u * 0.3, u * 0.3, u * 0.45);
    dc.fillRoundedRectangle(x - u * 0.6, y + u * 0.72, u * 1.2, u * 0.3, u * 0.1);
}

class RecordView extends WatchUi.View {
    private var _prs;
    private var _next;
    private var _timer = null;
    private var _gone = false;

    function initialize(prs, next) {
        View.initialize();
        _prs = prs;
        _next = next;
    }

    function onShow() {
        if (_timer == null && !_gone) {
            var t = new Timer.Timer();
            t.start(method(:onDone), 1000, false);
            _timer = t;
        }
    }

    function onHide() {
        var t = _timer;
        if (t != null) {
            (t as Timer.Timer).stop();
            _timer = null;
        }
    }

    function onDone() as Void {
        _timer = null;
        _gone = true;
        if (_next == :rest) {
            WatchUi.switchToView(new RestView(), new RestDelegate(), WatchUi.SLIDE_UP);
        } else if (_next == :finish) {
            openStopMenu(true);
        } else {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        drawRing(dc, C.GOLD, 360);
        drawTrophy(dc, w / 2, h * 0.32, w * 0.11, C.GOLD);
        text(dc, w / 2, h * 0.56, fTitle(), C.GOLD, "NEW RECORD");
        var label = _prs[0] + (_prs.size() > 1 ? " +" + (_prs.size() - 1) : "");
        drawFit(dc, w / 2, h * 0.66, label, w * 0.7, [fName()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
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

    // Big countdown on top, then what's next (exercise, set, kg x reps), then
    // -15 / Skip / +15. Buzz at 3 seconds left, strong buzz and back to the set at 0.
    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var app = getApp();
        var s = app.session;
        clear(dc);

        text(dc, w / 2, h * 0.13, bf(Graphics.FONT_XTINY), C.GRAY, "Rest");

        // Countdown and progress ring
        var left = app.restLeft();
        var counting = app.restTotal > 0;
        var soon = counting && left <= 3;
        text(dc, w / 2, h * 0.3, Graphics.FONT_NUMBER_MEDIUM, soon ? C.GOLD : Graphics.COLOR_WHITE, fmtTime(counting ? left : -left));
        if (counting) {
            var frac = left.toFloat() / app.restTotal;
            dc.setPenWidth(8);
            dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
            dc.drawArc(w / 2, h / 2, w / 2 - 6, Graphics.ARC_CLOCKWISE, 90, 90 - 359);
            if (frac > 0) {
                dc.setColor(soon ? C.GOLD : C.BLUE, Graphics.COLOR_TRANSPARENT);
                dc.drawArc(w / 2, h / 2, w / 2 - 6, Graphics.ARC_CLOCKWISE, 90, 90 - (360 * frac).toNumber());
            }
            dc.setPenWidth(1);
        }

        // Next up
        var e = s.curEx();
        var set = s.curSet();
        if (e != null && set != null && set["done"] != true) {
            var newEx = app.restNewEx;
            text(dc, w / 2, h * 0.445, bf(Graphics.FONT_XTINY), newEx ? C.GOLD : C.GRAY, newEx ? "NEXT EXERCISE" : "NEXT");
            drawFit(dc, w / 2, h * 0.515, e["name"], w * 0.78, [bf(Graphics.FONT_TINY)], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
            var side = s.curSide();
            var setTxt = s.setShortLabel() + (side == null ? "" : (side.equals("L") ? " Left" : " Right"));
            var target = fmtKg(set["kg"]) + " kg x " + (set["reps"] == null ? "--" : set["reps"]);
            drawFit(dc, w / 2, h * 0.585, setTxt + "  -  " + target, w * 0.8, [bf(Graphics.FONT_XTINY)], C.BLUE, Graphics.TEXT_JUSTIFY_CENTER);
        }

        // Buttons: -15 s, Skip, +15 s
        var by = h * 0.76;
        var br = w * 0.075;
        if (counting) {
            dc.setColor(C.DARK, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(w * 0.24, by, br);
            dc.fillCircle(w * 0.76, by, br);
            text(dc, w * 0.24, by, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, "-15");
            text(dc, w * 0.76, by, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, "+15");
        }
        dc.setColor(C.BLUE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w * 0.35, by - br, w * 0.3, br * 2, br);
        text(dc, w / 2, by, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, "Skip");
        text(dc, w / 2, h * 0.9, bf(Graphics.FONT_XTINY), Graphics.COLOR_WHITE, clockText());
    }
}

class RestDelegate extends WatchUi.InputDelegate {
    function initialize() {
        InputDelegate.initialize();
    }

    function onTap(evt) {
        var app = getApp();
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        if (app.restTotal > 0 && xy[1] > dev.screenHeight * 0.66 && xy[1] < dev.screenHeight * 0.86) {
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

    // Top button: skip the rest. Bottom button: 15 seconds more (it sits next
    // to the +15 on screen); when the rest counts up, it skips too.
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            return skip();
        }
        if (k == WatchUi.KEY_ESC) {
            if (getApp().restTotal > 0) {
                getApp().addRest(15);
                vibrate(25, 1);
                return true;
            }
            return skip();
        }
        return false;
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
        drawRing(dc, C.GREEN, 360);
        text(dc, w / 2, h * 0.2, fTitle(), C.GREEN, "Nice work!");
        drawFit(dc, w / 2, h * 0.31, _sum["name"], w * 0.7, [fBig(), fTitle()], Graphics.COLOR_WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        // Time · sets · volume, like the set screen's info line
        text(dc, w / 2, h * 0.45, fName(), Graphics.COLOR_WHITE,
            fmtTime(_sum["time"]) + "  ·  " + _sum["sets"] + " sets  ·  " + _sum["volume"] + " kg");
        var waiting = getApp().session.outboxCount();
        text(dc, w / 2, h * 0.58, fSub(), SUBTLE,
            waiting > 0 ? "Sending, keep Lift open" : "Saved to phone and Garmin");
        bottomButton(dc, "Done", LIME);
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

// ---- Still working out? ----------------------------------------------------------

function openIdlePrompt() {
    var app = getApp();
    if (app.idlePromptOpen) {
        return;
    }
    var m = new CardMenu(new MenuTitle("Still there?", "No set for 10 min"), LIME, Graphics.COLOR_WHITE);
    m.addItem(new TextItem(:here, "I'm still here", LIME));
    m.addItem(new TextItem(:finish, "Finish workout", C.GREEN));
    m.addItem(new TextItem(:discard, "Discard workout", 0xFF453A));
    app.idlePromptOpen = true;
    WatchUi.pushView(m, new CardMenuDelegate(m, new IdleDelegate()), WatchUi.SLIDE_UP);
}

function closeIdlePrompt() {
    var app = getApp();
    if (app.idlePromptOpen) {
        app.idlePromptOpen = false;
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

class IdleDelegate {
    function initialize() {
    }

    function onSelect(item) {
        var id = item.getId();
        var app = getApp();
        if (id == :here) {
            app.session.stillHere();
            closeIdlePrompt();
            WatchUi.requestUpdate();
            return;
        }
        if (id == :finish) {
            app.session.finishIdle();
        } else if (id == :discard) {
            app.session.discard();
        }
        app.idleAsked = false;
        closeIdlePrompt();
        goHome();
    }

    function onBack() {
        // Back = still here.
        getApp().session.stillHere();
        closeIdlePrompt();
    }
}

// "2/3 sets" counting a left + right pair as one set ("each side" for those).
function setsText(sets) {
    var done = [];
    var two = false;
    for (var j = 0; j < sets.size(); j++) {
        if (sets[j]["side"] != null) {
            two = true;
        }
        if (sets[j]["done"] == true) {
            done.add(sets[j]);
        }
    }
    return Session.pairCount(done) + "/" + Session.pairCount(sets) + " sets" + (two ? " each side" : "");
}

// ============================================================================
// Number pad for kg or reps: blue keys 1-9, then delete (red), 0 (hold or tap
// its lower part for .5, kg only) and a green tick to save.
// ============================================================================

const PAD_BLUE = 0x2C2C2E;  // app dark gray keys
// Keys as big as the round screen allows, clear of the button lines.
const PAD_ROWS = [0.285, 0.45, 0.615, 0.78];
const PAD_COLS = [0.255, 0.5, 0.745];
const PAD_KEY_W = 0.235;
const PAD_KEY_H = 0.155;
const PAD_VALUE_Y = 0.135;  // middle of the value box

const LB_PER_KG = 2.20462262;
const PAD_LB_X = 0.66;  // the KG / LB switch, right of the value box

// Exercises whose machine is marked in lb: the pad opens in lb for them.
function lbExercise(id) {
    var l = Application.Storage.getValue("lbEx");
    return l != null && id != null && l.indexOf(id) >= 0;
}

function setLbExercise(id, on) {
    if (id == null) {
        return;
    }
    var l = Application.Storage.getValue("lbEx");
    if (l == null) {
        l = [];
    }
    l.remove(id);
    if (on) {
        l.add(id);
    }
    Application.Storage.setValue("lbEx", l);
}

function round1(v) {
    return Math.round(v * 10.0) / 10.0;
}

class KeypadView extends WatchUi.View {
    var isKg;
    var lb = false;  // kg pad only: typing the lb number printed on the machine
    var str = "";  // what's been typed; empty = keep the current value

    function initialize(kg) {
        View.initialize();
        isKg = kg;
        if (kg) {
            var e = getApp().session.curEx();
            lb = e != null && lbExercise(e["exerciseId"]);
        }
    }

    function toggleLb() {
        if (!isKg) {
            return;
        }
        lb = !lb;
        str = "";
        var e = getApp().session.curEx();
        if (e != null) {
            setLbExercise(e["exerciseId"], lb);
        }
        WatchUi.requestUpdate();
    }

    function current() {
        var set = getApp().session.curSet();
        if (set == null) {
            return "--";
        }
        if (isKg) {
            if (lb && set["kg"] != null) {
                return fmtKg(round1(set["kg"].toFloat() * LB_PER_KG));
            }
            return fmtKg(set["kg"]);
        }
        return set["reps"] == null ? "--" : set["reps"].toString();
    }

    function press(k) {
        if (k.equals("<")) {
            if (str.length() >= 2 && str.substring(str.length() - 2, str.length()).equals(".5")) {
                str = str.substring(0, str.length() - 2);
            } else if (str.length() > 0) {
                str = str.substring(0, str.length() - 1);
            }
        } else if (k.equals(".5")) {
            if (isKg && str.find(".") == null) {
                str = (str.length() == 0 ? "0" : str) + ".5";
            }
        } else if (str.find(".") == null && str.length() < 3) {
            str = str.equals("0") ? k : str + k;
        }
        WatchUi.requestUpdate();
    }

    function save() {
        if (str.length() > 0) {
            var s = getApp().session;
            if (isKg && lb) {
                s.setKg(round1(str.toFloat() / LB_PER_KG));
            } else if (isKg) {
                s.setKg(str.toFloat());
            } else {
                s.setReps(str.toNumber());
            }
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    // A font smaller than FONT_XTINY for the .5 (scalable font where the watch has one).
    private var _tiny = null;
    private function tinyFont(h) {
        if (_tiny == null) {
            _tiny = Graphics.FONT_XTINY;
            if (Graphics has :getVectorFont) {
                var f = Graphics.getVectorFont({
                    :face => ["RobotoCondensedRegular", "RobotoRegular", "BionicRegular"],
                    :size => (h * 0.055).toNumber()
                });
                if (f != null) { _tiny = f; }
            }
        }
        return _tiny;
    }

    private function key(dc, x, y, label, small) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        // Dark gray rounded key, like the app's buttons.
        var kw = w * PAD_KEY_W;
        var kh = h * PAD_KEY_H;
        // Same dark card as the set screen
        dc.setColor(CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - kw / 2, y - kh / 2, kw, kh, h * 0.035);
        var kf = vf(h * (small != null ? 0.09 : 0.12), true);
        if (small != null) {
            text(dc, x, y - h * 0.024, kf, Graphics.COLOR_WHITE, label);
            text(dc, x, y + h * 0.046, tinyFont(h), SUBTLE, small);
        } else {
            text(dc, x, y, kf, Graphics.COLOR_WHITE, label);
        }
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        clear(dc);
        buttonLines(dc, C.GREEN, Graphics.COLOR_WHITE);  // top = save, bottom = cancel
        // Value on a highlighted box (typed value, or the current one dimmed)
        var shown = str.length() > 0 ? str : current();
        var f = vf(h * 0.095, true);
        var tw = dc.getTextWidthInPixels(shown, f) + w * 0.08;
        var th = h * 0.115;
        var vy = h * PAD_VALUE_Y;
        // Value box like the set screen: black with a blue border.
        // On the kg pad it moves left to make room for the KG / LB switch.
        var bx = isKg ? w * 0.42 : w / 2;
        if (tw < w * 0.24) { tw = w * 0.24; }
        dc.setColor(OLIVE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(bx - tw / 2, vy - th / 2, tw, th, th * 0.22);
        dc.setPenWidth(3);
        dc.setColor(lb ? C.GOLD : C.BLUE, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(bx - tw / 2, vy - th / 2, tw, th, th * 0.22);
        dc.setPenWidth(1);
        text(dc, bx, vy, f, str.length() > 0 ? Graphics.COLOR_WHITE : SUBTLE, shown);
        if (isKg) {
            // Switch: shows the unit you are typing in; tap to change.
            var pw = w * 0.13;
            var ph = h * 0.085;
            var px = w * PAD_LB_X;
            dc.setColor(lb ? C.GOLD : CARD, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(px - pw / 2, vy - ph / 2, pw, ph, ph / 2);
            dc.setColor(lb ? Graphics.COLOR_BLACK : LIME, Graphics.COLOR_TRANSPARENT);
            dc.drawText(px, vy, vf(h * 0.052, true), lb ? "LB" : "KG", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            if (lb && str.length() > 0) {
                // What it will be saved as (under the 0 key)
                dc.setColor(C.GRAY, Graphics.COLOR_TRANSPARENT);
                dc.drawText(w / 2, h * 0.905, tinyFont(h), "= " + fmtKg(round1(str.toFloat() / LB_PER_KG)) + " kg",
                    Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
        }
        for (var row = 0; row < 3; row++) {
            for (var col = 0; col < 3; col++) {
                key(dc, w * PAD_COLS[col], h * PAD_ROWS[row], (row * 3 + col + 1).toString(), null);
            }
        }
        var by = h * PAD_ROWS[3];
        // Delete: red backspace shape (pointed left side) with a white x
        var dx = w * PAD_COLS[0];
        var d = w * 0.075;
        dc.setColor(0xFF5A52, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[dx - d, by], [dx - d * 0.45, by - d * 0.6], [dx + d * 0.9, by - d * 0.6],
            [dx + d * 0.9, by + d * 0.6], [dx - d * 0.45, by + d * 0.6]]);
        var qx = dx + d * 0.25;
        var q = d * 0.27;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(5);
        dc.drawLine(qx - q, by - q, qx + q, by + q);
        dc.drawLine(qx - q, by + q, qx + q, by - q);
        // 0 (with .5 for kg)
        key(dc, w * PAD_COLS[1], by, "0", isKg ? ".5" : null);
        // Green tick: save
        var cx = w * PAD_COLS[2];
        var c = w * 0.055;
        dc.setColor(C.GREEN, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(9);
        dc.drawLine(cx - c, by, cx - c / 3, by + c * 0.7);
        dc.drawLine(cx - c / 3, by + c * 0.7, cx + c, by - c * 0.7);
        dc.setPenWidth(1);
    }
}

class KeypadDelegate extends WatchUi.InputDelegate {
    private var _v;

    function initialize(v) {
        InputDelegate.initialize();
        _v = v;
    }

    // [row, col] of the key under a point, or null.
    private function hit(xy) {
        var dev = System.getDeviceSettings();
        var fx = xy[0].toFloat() / dev.screenWidth;
        var fy = xy[1].toFloat() / dev.screenHeight;
        if (fy < 0.2 || fy > 0.88 || fx < 0.12 || fx > 0.88) {
            return null;
        }
        var row = 3;
        for (var i = 0; i < 3; i++) {
            if (fy < (PAD_ROWS[i] + PAD_ROWS[i + 1]) / 2) {
                row = i;
                break;
            }
        }
        var col = fx < (PAD_COLS[0] + PAD_COLS[1]) / 2 ? 0 : (fx < (PAD_COLS[1] + PAD_COLS[2]) / 2 ? 1 : 2);
        return [row, col, fy];
    }

    function onTap(evt) {
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        if (_v.isKg && xy[1] < dev.screenHeight * 0.2 && xy[0] > dev.screenWidth * (PAD_LB_X - 0.08)) {
            _v.toggleLb();
            return true;
        }
        var p = hit(xy);
        if (p == null) {
            return true;
        }
        if (p[0] < 3) {
            _v.press((p[0] * 3 + p[1] + 1).toString());
        } else if (p[1] == 0) {
            _v.press("<");
        } else if (p[1] == 2) {
            _v.save();
        } else {
            _v.press("0");  // hold it for .5 (kg)
        }
        return true;
    }

    // Hold the 0 key: .5
    function onHold(evt) {
        var p = hit(evt.getCoordinates());
        if (p != null && p[0] == 3 && p[1] == 1 && _v.isKg) {
            _v.press(".5");
        }
        return true;
    }

    // Top button: save. Back: close without changing.
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            _v.save();
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return true;
        }
        return false;
    }

    function onSwipe(evt) {
        return true;
    }
}


// ============================================================================
// Actions for the chosen exercise, on one screen (from the LIST):
// sets stepper, Add exercise / Replace / Remove / End workout tiles, Main menu.
// ============================================================================

const ACT_STEP_Y = 0.262;                 // sets pill centre
const ACT_TILE_Y = [0.352, 0.571];        // tile tops
const ACT_TILE_H = 0.193;
const ACT_TILE_X = [0.179, 0.512];        // tile lefts
const ACT_TILE_W = 0.307;
const ACT_MENU_Y = 0.845;
const END_TILE = 0x2A1512;
const SALMON = 0xFF6B5E;

function openActions() {
    var v = new ActionsView();
    WatchUi.switchToView(v, new ActionsDelegate(v), WatchUi.SLIDE_UP);
}

// Back from the panel to the LIST, on the chosen exercise.
function closeActions() {
    openOverview(true);
}


function iconPlus(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    var t = u * 0.24;
    dc.fillRectangle(x - u, y - t / 2, u * 2, t);
    dc.fillRectangle(x - t / 2, y - u, t, u * 2);
}

function iconMinus(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    var t = u * 0.24;
    dc.fillRectangle(x - u, y - t / 2, u * 2, t);
}

// Two arrows: top one to the right, bottom one to the left.
function iconSwap(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    var t = u * 0.22;
    var yt = y - u * 0.4;
    var yb = y + u * 0.4;
    dc.fillRectangle(x - u, yt - t / 2, u * 1.7, t);
    dc.fillPolygon([[x + u, yt], [x + u * 0.45, yt - u * 0.45], [x + u * 0.45, yt + u * 0.45]]);
    dc.fillRectangle(x - u * 0.7, yb - t / 2, u * 1.7, t);
    dc.fillPolygon([[x - u, yb], [x - u * 0.45, yb - u * 0.45], [x - u * 0.45, yb + u * 0.45]]);
}

function iconStop(dc, x, y, u, color) {
    dc.setColor(color, Graphics.COLOR_TRANSPARENT);
    dc.fillRoundedRectangle(x - u * 0.7, y - u * 0.7, u * 1.4, u * 1.4, u * 0.25);
}

class ActionsView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onUpdate(dc) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var s = getApp().session;
        clear(dc);
        buttonLines(dc, LIME, Graphics.COLOR_WHITE);  // top = back to the exercise, bottom = list
        var e = s.curEx();
        if (e == null) {
            text(dc, w / 2, h / 2, fTitle(), Graphics.COLOR_WHITE, "No exercise chosen");
            return;
        }
        var CJ = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(SUBTLE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.1, vf(h * 0.03, true), "CURRENT EXERCISE", CJ);
        var parts = splitName(e["name"]);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * 0.155, fitVf(dc, parts[0], w * 0.62, h * 0.052, true), parts[0], CJ);

        // Sets stepper: - 3 SETS +
        var py = h * ACT_STEP_Y;
        var pw = w * 0.574;
        var ph = h * 0.123;
        dc.setColor(CARD, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(w / 2 - pw / 2, py - ph / 2, pw, ph, ph / 2);
        var r = ph * 0.38;
        var n = Session.pairCount(e["sets"]);
        var canRemove = e["sets"].size() > 1;
        dc.setColor(0x2C2C2E, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(w * 0.276, py, r);
        dc.fillCircle(w * 0.724, py, r);
        iconMinus(dc, w * 0.276, py, r * 0.45, canRemove ? Graphics.COLOR_WHITE : 0x5A5A5E);
        iconPlus(dc, w * 0.724, py, r * 0.45, LIME);
        var nf = vf(h * 0.07, true);
        var lf = vf(h * 0.03, true);
        var ns = n.toString();
        var nw = dc.getTextWidthInPixels(ns, nf);
        var lw = dc.getTextWidthInPixels("SETS", lf);
        var gap = w * 0.012;
        var x0 = w / 2 - (nw + gap + lw) / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x0, py, nf, ns, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(SUBTLE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x0 + nw + gap, py + h * 0.012, lf, "SETS", Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        // Tiles
        var canDrop = s.exercises().size() > 1;
        tile(dc, 0, 0, :plus, "Add exercise", LIME, Graphics.COLOR_WHITE, CARD);
        tile(dc, 1, 0, :swap, "Replace", LIME, Graphics.COLOR_WHITE, CARD);
        tile(dc, 0, 1, :trash, "Remove", canDrop ? SALMON : 0x5A5A5E, canDrop ? SALMON : 0x5A5A5E, CARD);
        tile(dc, 1, 1, :stop, "End workout", SALMON, SALMON, END_TILE);

        // Main menu link
        var mf = vf(h * 0.036, true);
        dc.setColor(0xBDBDBD, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, h * ACT_MENU_Y, mf, "Main menu", CJ);
        var mw = dc.getTextWidthInPixels("Main menu", mf);
        dc.fillRectangle(w / 2 - mw / 2, h * (ACT_MENU_Y + 0.028), mw, 2);
    }

    private function tile(dc, col, row, icon, label, iconColor, textColor, bg) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var x = w * ACT_TILE_X[col];
        var y = h * ACT_TILE_Y[row];
        var tw = w * ACT_TILE_W;
        var th = h * ACT_TILE_H;
        dc.setColor(bg, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, tw, th, h * 0.04);
        var cx = x + tw / 2;
        var u = h * 0.022;
        var iy = y + th * 0.36;
        if (icon == :plus) {
            iconPlus(dc, cx, iy, u, iconColor);
        } else if (icon == :swap) {
            iconSwap(dc, cx, iy, u, iconColor);
        } else if (icon == :trash) {
            iconTrash(dc, cx, iy, u * 0.9, iconColor);
        } else {
            iconStop(dc, cx, iy, u, iconColor);
        }
        dc.setColor(textColor, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y + th * 0.7, fitVf(dc, label, tw * 0.88, h * 0.034, true), label,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

class ActionsDelegate extends WatchUi.InputDelegate {
    private var _v;

    function initialize(v) {
        InputDelegate.initialize();
        _v = v;
    }

    function onTap(evt) {
        var xy = evt.getCoordinates();
        var dev = System.getDeviceSettings();
        var fx = xy[0].toFloat() / dev.screenWidth;
        var fy = xy[1].toFloat() / dev.screenHeight;
        var s = getApp().session;
        var e = s.curEx();
        if (e == null) {
            return true;
        }
        // - / + on the sets pill
        if (fy > ACT_STEP_Y - 0.075 && fy < ACT_STEP_Y + 0.075) {
            if (fx < 0.4) {
                s.removeSet();
                WatchUi.requestUpdate();
            } else if (fx > 0.6) {
                s.addSet();
                vibrate(40, 1);
                WatchUi.requestUpdate();
            }
            return true;
        }
        // Tiles
        for (var row = 0; row < 2; row++) {
            if (fy >= ACT_TILE_Y[row] && fy <= ACT_TILE_Y[row] + ACT_TILE_H) {
                var col = fx < 0.5 ? 0 : 1;
                if (row == 0 && col == 0) {
                    openGroups(:add, -1);
                } else if (row == 0) {
                    openPicker(:replace, s.ei, s.altsFor(e["exerciseId"]), "Replace", true);
                } else if (col == 0) {
                    if (s.exercises().size() > 1) {
                        s.removeExercise(s.ei);
                        closeActions();
                    }
                } else {
                    openStopMenu(true);
                }
                return true;
            }
        }
        // Main menu = leave Lift for the watch's own menu. The workout is kept
        // (same as Resume Later): open Lift again and it carries on.
        if (fy > ACT_MENU_Y - 0.06 && fy < ACT_MENU_Y + 0.07) {
            System.exit();
        }
        return true;
    }

    // Top button: back to the exercise. Bottom button: back to the LIST.
    function onKey(evt) {
        var k = evt.getKey();
        if (k == WatchUi.KEY_ENTER) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            closeActions();
            return true;
        }
        return false;
    }

    // Swipe down (scroll back up) or right: back to the exercises.
    function onSwipe(evt) {
        var d = evt.getDirection();
        if (d == WatchUi.SWIPE_DOWN || d == WatchUi.SWIPE_RIGHT) {
            closeActions();
        }
        return true;
    }
}
