import Toybox.Lang;

// Converts between plain Monkey C values and Firestore's typed JSON
// ({"stringValue": ...}, {"mapValue": {"fields": ...}}, ...).
module Fs {
    function enc(v) {
        if (v == null) {
            return {"nullValue" => "NULL_VALUE"};
        }
        if (v instanceof Lang.Boolean) {
            return {"booleanValue" => v};
        }
        if (v instanceof Lang.Number || v instanceof Lang.Long) {
            return {"integerValue" => v.toString()};
        }
        if (v instanceof Lang.Float || v instanceof Lang.Double) {
            return {"doubleValue" => v};
        }
        if (v instanceof Lang.String) {
            return {"stringValue" => v};
        }
        if (v instanceof Lang.Array) {
            var out = [];
            for (var i = 0; i < v.size(); i++) {
                out.add(enc(v[i]));
            }
            return {"arrayValue" => {"values" => out}};
        }
        if (v instanceof Lang.Dictionary) {
            return {"mapValue" => {"fields" => encFields(v)}};
        }
        return {"stringValue" => v.toString()};
    }

    function encFields(d) {
        var f = {};
        var keys = d.keys();
        for (var i = 0; i < keys.size(); i++) {
            f[keys[i]] = enc(d[keys[i]]);
        }
        return f;
    }

    function dec(v) {
        if (v == null) {
            return null;
        }
        if (v.hasKey("stringValue")) {
            return v["stringValue"];
        }
        if (v.hasKey("integerValue")) {
            var l = v["integerValue"].toString().toLong();
            if (l != null && l < 2000000000l && l > -2000000000l) {
                return l.toNumber();
            }
            return l;
        }
        if (v.hasKey("doubleValue")) {
            return v["doubleValue"].toFloat();
        }
        if (v.hasKey("booleanValue")) {
            return v["booleanValue"];
        }
        if (v.hasKey("arrayValue")) {
            var vals = v["arrayValue"]["values"];
            var out = [];
            if (vals != null) {
                for (var i = 0; i < vals.size(); i++) {
                    out.add(dec(vals[i]));
                }
            }
            return out;
        }
        if (v.hasKey("mapValue")) {
            return decFields(v["mapValue"]["fields"]);
        }
        if (v.hasKey("timestampValue")) {
            return v["timestampValue"];
        }
        return null;
    }

    function decFields(f) {
        var out = {};
        if (f == null) {
            return out;
        }
        var keys = f.keys();
        for (var i = 0; i < keys.size(); i++) {
            out[keys[i]] = dec(f[keys[i]]);
        }
        return out;
    }

    // Number, Long, Float or null -> Float (or null).
    function num(v) {
        return v == null ? null : v.toFloat();
    }
}
