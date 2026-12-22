import Toybox.Application;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

class LiftLogApp extends Application.AppBase {
    var api;
    var session;
    var thumbs;
    var screen = null;      // :home, :workout, :rest, :done
    var selected = :reps;   // which box is active on the set screen (reps by default)
    var introShown = null;  // exercise whose picture screen was already shown

    // Rest timer
    private var _warned = false;
    var idleAsked = false;
    var restNewEx = false;  // the set after this rest is in a new exercise
    var idlePromptOpen = false;
    var restTotal = 0;      // seconds; 0 = count up
    var restPrs = null;
    private var _restStart = 0;
    private var _restEnd = 0;

    private var _timer = null;
    private var _ticks = 0;

    function initialize() {
        AppBase.initialize();
        api = new Api();
        session = new Session(api);
        thumbs = new Thumbs();
    }

    function onStart(state) {
        _timer = new Timer.Timer();
        _timer.start(method(:onTick), 1000, true);
    }

    function onStop(state) {
        if (_timer != null) {
            _timer.stop();
        }
        // Watch apps can't run in the background. If you leave mid-workout, save
        // what Garmin recorded so far; the sets stay on the watch and recording
        // starts again when you reopen Lift.
        if (session != null && session.w != null) {
            session.recorder.save();
        }
    }

    function getInitialView() {
        // Just the logo for a second, then home (or pairing).
        return [new SplashView(), new BusyDelegate()];
    }

    function firstView() {
        if (Api.isPaired()) {
            var home = new HomeView(false);
            return [home, new HomeDelegate(home)];
        }
        var pair = new PairView();
        return [pair, new PairDelegate(pair)];
    }

    // ---- Rest ----------------------------------------------------------------

    function startRest(seconds, prs) {
        restTotal = seconds == null ? 0 : seconds;
        restPrs = prs;
        _restStart = Time.now().value();
        _restEnd = _restStart + restTotal;
        _warned = restTotal <= 3;
    }

    function stopRest() {
        restTotal = 0;
        _restEnd = 0;
        restPrs = null;
    }

    function addRest(sec) {
        _restEnd += sec;
        if (_restEnd - Time.now().value() > 3) {
            _warned = false;
        }
        if (_restEnd - Time.now().value() > restTotal) {
            restTotal = _restEnd - Time.now().value();
        }
        WatchUi.requestUpdate();
    }

    // Seconds left (negative = seconds since the rest started, when counting up).
    function restLeft() {
        if (restTotal > 0) {
            var l = _restEnd - Time.now().value();
            return l < 0 ? 0 : l;
        }
        return _restStart - Time.now().value();
    }

    // ---- Once a second ------------------------------------------------------------

    function onTick() as Void {
        _ticks += 1;
        // A short buzz 3 seconds before the rest ends, so you can get set.
        // (The trial set screen shows the rest as a ring on the set screen itself.)
        var resting = screen == :rest || (newSetStyle() && session.w != null && screen != :progress && screen != :done);
        if (resting && restTotal > 0 && !_warned && _restEnd - Time.now().value() <= 3) {
            _warned = true;
            vibrate(150, 1);
        }
        if (resting && restTotal > 0 && Time.now().value() >= _restEnd) {
            stopRest();
            vibrate(400, 3);
            if (screen == :rest) {
                WatchUi.popView(WatchUi.SLIDE_DOWN);
            } else {
                WatchUi.requestUpdate();
            }
        }
        // No set ticked for 10 minutes: ask. No answer 20 minutes later: save it.
        if (session.w != null) {
            var idle = session.idleSec();
            if (idle >= 1800) {
                idleAsked = false;
                session.finishIdle();
                vibrate(400, 2);
                closeIdlePrompt();
                goHome();
                return;
            } else if (idle >= 600 && !idleAsked) {
                idleAsked = true;
                vibrate(500, 3);
                openIdlePrompt();
            } else if (idle < 600) {
                idleAsked = false;
            }
        }
        // The phone finished or discarded the workout.
        if (session.w == null && idlePromptOpen) {
            closeIdlePrompt();
        }
        if (screen == :workout && session.w == null) {
            screen = null;
            goHome();
            return;
        }
        // On the home screen, pick up routine changes made on the phone.
        if (Api.isPaired() && screen == :home && _ticks % 30 == 0) {
            session.fetchPayload(null);
        }
        // A finished workout is sent again every 5 seconds until it gets through.
        if (Api.isPaired() && _ticks % 5 == 0 && session.outboxCount() > 0) {
            session.flushOutbox();
        }
        if (Api.isPaired() && _ticks % 15 == 0) {
            session.retry();
            if (session.w != null || screen == :home) {
                session.pull(method(:onPulled));
            }
        }
        if (screen != null) {
            WatchUi.requestUpdate();
        }
    }

    function onPulled(result) {
        if (result == :ended) {
            vibrate(200, 1);
        }
        WatchUi.requestUpdate();
    }
}

function getApp() as LiftLogApp {
    return Application.getApp() as LiftLogApp;
}
