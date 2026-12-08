import Toybox.Lang;

// Simulator-only build (monkey.sim.jungle): sample routines so the app can be
// tried without pairing. Never part of the .prg that goes on the real watch.
module Demo {
    const ON = true;

    // One routine exercise: sets x (kg, reps), rest seconds, best [kg, 1RM, set vol, session vol, reps, session reps, bodyweight].
    function ex(id, name, kg, reps, sets, rest) {
        var s = [];
        var prev = [];
        for (var i = 0; i < sets; i++) {
            s.add({"k" => "normal", "w" => kg, "r" => reps});
            prev.add(k(kg) + "x" + reps);
        }
        var orm = kg * (1 + reps / 30.0);
        return {
            "e" => id, "n" => name, "r" => rest, "s" => s,
            "b" => [kg, orm, kg * reps, kg * reps * sets, reps, reps * sets, 0],
            "p" => join(prev), "a" => "", "t" => "Try " + k(kg + 2.5) + " kg x " + reps
        };
    }

    // 25.0 -> "25", 7.5 -> "7.5"
    function k(v) {
        var f = v.toFloat();
        return f == f.toNumber().toFloat() ? f.toNumber().toString() : f.format("%.1f");
    }

    function join(list) {
        var out = "";
        for (var i = 0; i < list.size(); i++) {
            out += (i > 0 ? "," : "") + list[i];
        }
        return out;
    }

    function routine(id, name, g, exs) {
        return {"id" => id, "name" => name, "g" => g, "ex" => exs};
    }

    function payload() {
        var push = [
            ex("incline-chest-press-machine", "Incline Chest Press (Machine)", 25.0, 12, 2, 90),
            ex("lateral-raise-cable", "Lateral Raise (Cable)", 7.5, 12, 3, 60),
            ex("triceps-pushdown-cable", "Triceps Pushdown (Cable)", 30.0, 10, 3, 60)
        ];
        var pull = [
            ex("lat-pulldown-cable", "Lat Pulldown (Cable)", 55.0, 10, 3, 90),
            ex("seated-row-machine", "Seated Row (Machine)", 40.0, 10, 2, 90),
            ex("hammer-curl-dumbbell", "Hammer Curl (Dumbbell)", 12.5, 10, 2, 60)
        ];
        var legs = [
            ex("leg-press-machine", "Leg Press (Machine)", 120.0, 10, 3, 120),
            ex("leg-extension-machine", "Leg Extension (Machine)", 45.0, 12, 3, 90),
            ex("seated-calf-raise", "Seated Calf Raise", 30.0, 15, 3, 60)
        ];
        var upper = [
            ex("incline-bench-press-smith-machine", "Incline Bench Press (Smith Machine)", 40.0, 8, 3, 120),
            ex("face-pull-cable", "Face Pull (Cable)", 25.0, 12, 3, 60),
            ex("triceps-kickback-cable", "Triceps Kickback (Cable)", 10.0, 12, 2, 60)
        ];
        var rs = [];
        var gyms = ["sitra", "salmaniya"];
        for (var g = 0; g < 2; g++) {
            rs.add(routine("demo-push", "1. Push", gyms[g], push));
            rs.add(routine("demo-pull", "2. Pull", gyms[g], pull));
            rs.add(routine("demo-legs", "3. Legs", gyms[g], legs));
            rs.add(routine("demo-upper", "4. Upper", gyms[g], upper));
        }
        return {
            "sides" => "lateral-raise-cable,triceps-kickback-cable,seated-row-machine,hammer-curl-dumbbell",
            "shared" => "hammer-curl-dumbbell",
            "gym" => "sitra",
            "gymAt" => 0,
            "routines" => rs
        };
    }

    // Exercise library for Add / Replace: "id|Name|drawing|previous|best" joined by ";".
    function lib() {
        return {
            "Chest" => "chest-press-machine|Chest Press (Machine)||30x10|30/40/300/900/10/30/0;pec-deck-machine|Pec Deck (Machine)||35x12|35/49/420/1260/12/36/0",
            "Back" => "cable-row|Seated Cable Row||45x10|45/60/450/1350/10/30/0;pull-up|Pull Up||x8|0/0/0/0/8/24/1",
            "Shoulders" => "shoulder-press-machine|Shoulder Press (Machine)||25x10|25/33/250/750/10/30/0",
            "Biceps" => "bicep-curl-cable|Bicep Curl (Cable)||20x12|20/28/240/720/12/36/0",
            "Triceps" => "overhead-triceps-extension-cable|Overhead Triceps Extension (Cable)||20x12|20/28/240/720/12/36/0",
            "Legs" => "hack-squat-machine|Hack Squat (Machine)||60x10|60/80/600/1800/10/30/0"
        };
    }
}
