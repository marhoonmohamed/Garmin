import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.FitContributor;
import Toybox.Lang;
import Toybox.Sensor;
import Toybox.System;

// Records the workout as a Garmin "Strength Training" activity (heart rate,
// time, calories). Each finished set closes a lap with its kg and reps saved
// as extra lap fields, since watch apps can't write Garmin's own set list.
class Recorder {
    private var _session = null;
    private var _repsField = null;
    private var _kgField = null;

    function initialize() {
    }

    function isRecording() {
        return _session != null && _session.isRecording();
    }

    // title = the routine name, shown in Garmin Connect (null = "Strength").
    function start(title) {
        if (_session != null) {
            return;
        }
        try {
            Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE]);
        } catch (e) {
        }
        // Garmin Connect shows the routine name (e.g. "Pull") instead of "Strength".
        var name = "Strength";
        if (title instanceof String && title.length() > 0) {
            name = title;
            if (name.length() > 30) {
                name = name.substring(0, 30);
            }
        }
        try {
            _session = ActivityRecording.createSession({
                :name => name,
                :sport => Activity.SPORT_TRAINING,
                :subSport => Activity.SUB_SPORT_STRENGTH_TRAINING
            });
            _repsField = _session.createField("reps", 0, FitContributor.DATA_TYPE_UINT16, {:mesgType => FitContributor.MESG_TYPE_LAP, :units => "reps"});
            _kgField = _session.createField("weight", 1, FitContributor.DATA_TYPE_FLOAT, {:mesgType => FitContributor.MESG_TYPE_LAP, :units => "kg"});
            _session.start();
        } catch (e) {
            _session = null;
        }
    }

    function lap(kg, reps) {
        if (_session == null) {
            return;
        }
        if (_repsField != null && reps != null) {
            _repsField.setData(reps);
        }
        if (_kgField != null && kg != null) {
            _kgField.setData(kg.toFloat());
        }
        _session.addLap();
    }

    function save() {
        if (_session == null) {
            return;
        }
        if (_session.isRecording()) {
            _session.stop();
        }
        _session.save();
        _session = null;
    }

    function discard() {
        if (_session == null) {
            return;
        }
        if (_session.isRecording()) {
            _session.stop();
        }
        _session.discard();
        _session = null;
    }

    // Average / max heart rate and calories of the recording so far (each may be null).
    static function summary() {
        var info = Activity.getActivityInfo();
        if (info == null) {
            return {};
        }
        var out = {};
        var avg = info.averageHeartRate;
        var max = info.maxHeartRate;
        var kcal = info.calories;
        if (avg != null && avg > 0) {
            out["avgHr"] = avg;
        }
        if (max != null && max > 0) {
            out["maxHr"] = max;
        }
        if (kcal != null && kcal > 0) {
            out["kcal"] = kcal;
        }
        return out;
    }

    static function heartRate() {
        if (Demo.ON) {
            // Simulator demo: a believable, gently changing heart rate.
            return 112 + (System.getClockTime().sec / 6);
        }
        var info = Activity.getActivityInfo();
        return info == null ? null : info.currentHeartRate;
    }
}
