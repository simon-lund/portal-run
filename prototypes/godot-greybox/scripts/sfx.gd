class_name Sfx
extends Node
## Tiny synthesized sound effects (no audio assets): each sound is a few generated
## square/sine sweeps baked into an AudioStreamWAV at startup.

const RATE := 22050
var _players := {}


func _ready() -> void:
	_make("step", [[520.0, 520.0, 0.035, 0.12]], "square")
	_make("push", [[140.0, 90.0, 0.09, 0.35]], "square")
	_make("blocked", [[110.0, 100.0, 0.08, 0.25]], "square")
	_make("portal", [[300.0, 1100.0, 0.18, 0.3]], "sine")
	_make("fizzle", [[400.0, 150.0, 0.12, 0.2]], "square")
	_make("teleport", [[1200.0, 250.0, 0.16, 0.3]], "sine")
	_make("switch", [[660.0, 880.0, 0.05, 0.18]], "sine")
	_make("right", [[523.0, 523.0, 0.08, 0.3], [784.0, 784.0, 0.12, 0.3]], "sine")
	_make("wrong", [[220.0, 180.0, 0.18, 0.3]], "square")
	_make("win", [[523.0, 523.0, 0.09, 0.3], [659.0, 659.0, 0.09, 0.3], [784.0, 784.0, 0.09, 0.3], [1047.0, 1047.0, 0.22, 0.3]], "sine")


func play(name: String) -> void:
	var p: AudioStreamPlayer = _players.get(name)
	if p:
		p.pitch_scale = randf_range(0.95, 1.05)
		p.play()


# segments: [freq_from, freq_to, seconds, volume]
func _make(name: String, segments: Array, wave: String) -> void:
	var data := PackedByteArray()
	for seg: Array in segments:
		var n := int(RATE * float(seg[2]))
		var phase := 0.0
		for i in n:
			var t := float(i) / n
			var f := lerpf(seg[0], seg[1], t)
			phase += TAU * f / RATE
			var v := sin(phase) if wave == "sine" else (1.0 if sin(phase) >= 0.0 else -1.0)
			var env := minf(1.0, t * 20.0) * (1.0 - t)
			var sample := int(clampf(v * env * float(seg[3]), -1.0, 1.0) * 32767.0)
			data.append(sample & 0xff)
			data.append((sample >> 8) & 0xff)
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = RATE
	wav.data = data
	var p := AudioStreamPlayer.new()
	p.stream = wav
	add_child(p)
	_players[name] = p
