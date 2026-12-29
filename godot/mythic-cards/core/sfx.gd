extends Node
## Sounds made by tools/make_audio.py. Two music loops, a small pool of voices.
var pool: Array = []
var music := AudioStreamPlayer.new()
var now := ""
var streams := {}

func _ready() -> void:
	for b in ["Sfx", "Music"]:
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, b)
	for i in 12:
		var p := AudioStreamPlayer.new()
		p.bus = "Sfx"
		add_child(p)
		pool.append(p)
	music.bus = "Music"
	add_child(music)

func volumes(sfx: float, mus: float) -> void:
	for x in [["Sfx", sfx], ["Music", mus]]:
		var i := AudioServer.get_bus_index(x[0])
		if i < 0: continue
		AudioServer.set_bus_volume_db(i, linear_to_db(maxf(x[1], 0.0001)))
		AudioServer.set_bus_mute(i, x[1] <= 0.001)

func _stream(n: String) -> AudioStream:
	if not streams.has(n): streams[n] = load("res://audio/%s.wav" % n)
	return streams[n]

func play(n: String, pitch := 1.0) -> void:
	for p in pool:
		if not p.playing:
			p.stream = _stream(n)
			p.pitch_scale = pitch
			p.play()
			return

func track(n: String) -> void:
	if now == n: return
	now = n
	var st: AudioStreamWAV = _stream(n)
	st.loop_mode = AudioStreamWAV.LOOP_FORWARD
	st.loop_end = int(st.get_length() * st.mix_rate)
	var tw := create_tween()
	if music.playing: tw.tween_property(music, "volume_db", -40.0, 0.4)
	tw.tween_callback(func():
		music.stream = st
		music.play())
	tw.tween_property(music, "volume_db", 0.0, 0.8).from(-30.0)
