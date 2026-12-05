import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.FitContributor;
import Toybox.Lang;
import Toybox.Sensor;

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

    function start() {
        if (_session != null) {
            return;
        }
        try {
            Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE]);
        } catch (e) {
        }
        try {
            _session = ActivityRecording.createSession({
                :name => "Strength",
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
        if (info.averageHeartRate != null && info.averageHeartRate > 0) {
            out["avgHr"] = info.averageHeartRate;
        }
        if (info.maxHeartRate != null && info.maxHeartRate > 0) {
            out["maxHr"] = info.maxHeartRate;
        }
        if (info.calories != null && info.calories > 0) {
            out["kcal"] = info.calories;
        }
        return out;
    }

    static function heartRate() {
        var info = Activity.getActivityInfo();
        return info == null ? null : info.currentHeartRate;
    }
}
