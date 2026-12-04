import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

class LiftLogApp extends Application.AppBase {
    var client as FirebaseClient;

    function initialize() {
        AppBase.initialize();
        client = new FirebaseClient();
    }

    function getInitialView() as [Views] or [Views, InputDelegates] {
        if (FirebaseClient.isPaired()) {
            var main = new MainView();
            return [main, new MainDelegate(main)];
        }
        var pair = new PairView();
        return [pair, new PairDelegate(pair)];
    }
}

function getApp() as LiftLogApp {
    return Application.getApp() as LiftLogApp;
}
