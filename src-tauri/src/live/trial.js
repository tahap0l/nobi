// The far end of a talk, for the CI job alone (trial.rs): a second connection in the bubble's own web view. It takes
// the page's offer, sends a tone, and says what OpenAI's voice model would say of a talk.
(() => {
  /** `microphone`: which one the web view gave, or why none. `heard`: how many packets of it have arrived here. */
  const trial = (window.__trial = { answer: "", error: "", microphone: "", heard: 0, messages: [] });
  const devices = navigator.mediaDevices;
  const asks = devices?.getUserMedia?.bind(devices);
  if (asks) {
    devices.getUserMedia = async (what) => {
      try {
        const stream = await asks(what);
        trial.microphone = stream.getAudioTracks()[0]?.label || "one without a name";
        return stream;
      } catch (err) {
        trial.microphone = `none, ${err.name}`;
        throw err;
      }
    };
  }

  const tone = async (pitch) => {
    const sound = new AudioContext();
    await sound.resume();
    const [from, to] = [sound.createOscillator(), sound.createMediaStreamDestination()];
    from.frequency.value = pitch;
    from.connect(to);
    from.start();
    return to.stream;
  };

  /** Where there is no microphone: the page gets a tone instead, and its first try is forgotten. */
  trial.pretend = () => {
    devices.getUserMedia = () => tone(330);
    for (const el of document.querySelectorAll(".turn")) el.remove();
    return "";
  };

  const talks = (channel) => {
    const says = (message) => channel.send(JSON.stringify(message));
    channel.addEventListener("message", ({ data }) => trial.messages.push(JSON.parse(data).type));
    const begins = () => {
      says({ type: "session.started" });
      says({ type: "session.input_transcript.delta", delta: "What time is it?", start_ms: 100, end_ms: 900 });
      says({ type: "session.output_transcript.delta", delta: "Eight o'clock.", start_ms: 1_500, end_ms: 2_400 });
    };
    if (channel.readyState === "open") begins();
    else channel.addEventListener("open", begins);
  };

  const call = async (offer) => {
    const far = new RTCPeerConnection();
    const sound = await tone(440);
    far.addTrack(sound.getAudioTracks()[0], sound);
    far.addEventListener("datachannel", ({ channel }) => talks(channel));
    await far.setRemoteDescription({ type: "offer", sdp: offer });
    await far.setLocalDescription(await far.createAnswer());
    for (let i = 0; i < 25 && far.iceGatheringState !== "complete"; i++) await new Promise((done) => setTimeout(done, 100));
    trial.answer = far.localDescription.sdp;
    setInterval(async () => {
      for (const one of (await far.getStats()).values()) {
        if (one.type === "inbound-rtp") trial.heard = one.packetsReceived;
      }
    }, 300);
  };
  trial.call = (offer) => {
    Object.assign(trial, { answer: "", error: "", heard: 0, messages: [] });
    call(offer).catch((err) => (trial.error = String(err)));
    return "";
  };

  /** What the bubble shows, and what has come here. */
  trial.now = () => {
    // The bar of a dictation looks the same and stands before it.
    const bar = document.querySelector(".live-bar:not(.dictate-bar)");
    const { microphone, heard, error, messages } = trial;
    return JSON.stringify({
      can: typeof RTCPeerConnection === "function" && typeof devices?.getUserMedia === "function",
      agent: navigator.userAgent,
      state: bar && !bar.hidden ? bar.dataset.state : "",
      said: [...document.querySelectorAll(".live-said > *")].map((el) => el.textContent),
      code: [...document.querySelectorAll(".live-why code")].at(-1)?.textContent ?? "",
      microphone, heard, error, messages,
    });
  };
  return "";
})();
