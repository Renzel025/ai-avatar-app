(() => {
  const profileScreen = document.getElementById("profile-screen");
  const chatScreen = document.getElementById("chat-screen");
  const nameInput = document.getElementById("profile-name");
  const factsInput = document.getElementById("profile-facts");
  const saveProfileBtn = document.getElementById("save-profile-btn");
  const editProfileBtn = document.getElementById("edit-profile-btn");
  const robot = document.getElementById("robot");
  const statusEl = document.getElementById("status");
  const log = document.getElementById("log");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const micBtn = document.getElementById("mic-btn");
  const heroChat = document.querySelector(".hero-chat");

  const PROFILE_KEY = "ai-avatar-profile";
  let history = [];

  function loadProfile() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    } catch {
      return null;
    }
  }

  function profileToText(profile) {
    if (!profile) return "";
    const lines = [];
    if (profile.name) lines.push(`Name: ${profile.name}`);
    if (profile.facts) lines.push(profile.facts);
    return lines.join("\n");
  }

  function showChatScreen() {
    profileScreen.classList.add("hidden");
    chatScreen.classList.remove("hidden");
  }

  function showProfileScreen() {
    const profile = loadProfile();
    if (profile) {
      nameInput.value = profile.name || "";
      factsInput.value = profile.facts || "";
    }
    chatScreen.classList.add("hidden");
    profileScreen.classList.remove("hidden");
  }

  saveProfileBtn.addEventListener("click", () => {
    const profile = { name: nameInput.value.trim(), facts: factsInput.value.trim() };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    showChatScreen();

  // An empty log gives a visitor nothing to react to, so the avatar opens the
  // conversation itself. Not spoken aloud — nobody asked it to talk yet.
  if (!log.children.length) {
    addMessage(
      "bot",
      "Hi, I'm Renzel's AI avatar. Ask me about his infrastructure work, the automation projects below, or how to get in touch."
    );
  }
  });

  editProfileBtn.addEventListener("click", showProfileScreen);

  // The model is told not to use markdown, but it reaches for bold anyway when
  // it lists things. Rendered through textContent those become literal
  // asterisks, and speechSynthesis reads them out loud.
  function stripMarkup(text) {
    return String(text || "")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/(^|[\s(])\*(\S.*?)\*(?=[\s).,!?]|$)/g, "$1$2")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/`([^`]+)`/g, "$1");
  }

  function addMessage(role, text) {
    const div = document.createElement("div");
    div.className = `msg ${role}`;
    div.textContent = stripMarkup(text);
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  // What the page can actually hand over, as opposed to describe. Everything
  // here already exists on the project cards — this just makes it reachable
  // from a sentence instead of only by scrolling.
  let projectCatalog = [];

  function simplify(title) {
    return String(title || "").toLowerCase().replace(/\([^)]*\)/g, "").trim();
  }

  function attachmentsFor(question, reply) {
    const hay = `${question}\n${reply}`.toLowerCase();
    const items = [];

    if (/\b(resume|cv|curriculum vitae)\b/.test(hay)) {
      items.push({ label: "Download CV", href: "/Renzel-Hernandez-Resume.docx", download: true });
    }

    const hits = projectCatalog.filter((project) => {
      const name = simplify(project.title);
      return name && hay.includes(name);
    });

    // A reply that lists everything matches every project, which produced a
    // wall of identical "Watch demo" chips with no way to tell them apart.
    // A list answer is already a menu — attaching to it helps nobody. Only
    // offer items when the answer is actually about one or two projects.
    if (hits.length && hits.length <= 2) {
      const tag = (title) => simplify(title).split(/\s+/).slice(0, 3).join(" ");

      for (const project of hits) {
        // With two projects in play the labels have to say which is which.
        const prefix = hits.length > 1 ? `${tag(project.title)} — ` : "";

        for (const d of PROJECT_DEMO) {
          if (project.id && project.id.includes(d.match)) {
            items.push({ label: `${prefix}${d.label || "Watch demo"}`, demo: d.src, kind: d.kind });
          }
        }
        for (const l of PROJECT_LINKS) {
          if (project.id && project.id.includes(l.match)) {
            items.push({ label: `${prefix}${l.label}`, href: l.href });
          }
        }
      }
    }

    return items.slice(0, 6);
  }

  function addAttachments(afterEl, items) {
    if (!items.length) return;
    const row = document.createElement("div");
    row.className = "msg-actions";

    for (const item of items) {
      let el;
      if (item.demo) {
        el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", () => openDemo(item.demo, item.kind));
      } else {
        el = document.createElement("a");
        el.href = item.href;
        if (item.download) el.setAttribute("download", "");
        else { el.target = "_blank"; el.rel = "noopener"; }
      }
      el.className = "msg-action";
      el.textContent = item.label;
      row.appendChild(el);
    }

    afterEl.insertAdjacentElement("afterend", row);
    log.scrollTop = log.scrollHeight;
  }

  function setTalking(isTalking) {
    robot.classList.toggle("talking", isTalking);
  }

  // The avatar's expression is driven by the same state machine as the status
  // line, so the face and the label can never disagree.
  const MOODS = { idle: "idle", listening: "listening", thinking: "thinking", speaking: "speaking", error: "thinking" };
  function setMood(state) {
    if (window.Avatar) window.Avatar.setMood(MOODS[state] || "idle");
  }

  // The Web Speech API has no explicit male/female setting — only a list of
  // named voices that differs per browser/OS. Auto-pick whichever available
  // voice's name suggests a male voice, so it adapts to whatever the
  // visitor's device actually offers instead of hardcoding one voice name
  // that might not exist everywhere.
  // Voice choice matters far more than pitch here. Platforms ship a mix of
  // modern neural voices and decades-old novelty ones, and the old ones are
  // genuinely painful over a paragraph — so rank by quality and skip the
  // known-bad ones entirely rather than hinting at a gender.
  const GOOD_VOICES = [
    "google us english", "google uk english male", "google uk english female",
    "microsoft aria", "microsoft guy", "microsoft jenny", "microsoft david", "microsoft mark",
    "alex", "samantha", "daniel", "karen", "tessa", "moira", "rishi",
  ];

  // Old formant-synthesis voices. Robotic in the bad way: metallic, clipped,
  // and hard to follow.
  const AVOID_VOICES = [
    "fred", "junior", "ralph", "albert", "zarvox", "trinoids", "boing", "bells",
    "bubbles", "cellos", "bahh", "wobble", "whisper", "organ", "superstar",
    "jester", "good news", "bad news", "novelty", "eddy", "flo", "grandma",
    "grandpa", "reed", "rocko", "sandy", "shelley",
  ];

  function pickMaleVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
    const pool = (english.length ? english : voices)
      .filter((v) => !AVOID_VOICES.some((bad) => v.name.toLowerCase().includes(bad)));
    if (!pool.length) return null;

    for (const want of GOOD_VOICES) {
      const hit = pool.find((v) => v.name.toLowerCase().includes(want));
      if (hit) return hit;
    }
    // Network voices are the neural ones in Chrome and are clearer than the
    // bundled fallbacks.
    return pool.find((v) => v.localService === false) || pool[0];
  }

  // Chrome populates the voice list asynchronously: the very first getVoices()
  // returns [], so the first reply spoke in the platform default voice (usually
  // female) and only later ones got the male pick. Resolve it once the list
  // arrives and keep it, instead of re-querying mid-utterance.
  let selectedVoice = null;
  if ("speechSynthesis" in window) {
    const refreshVoice = () => {
      const picked = pickMaleVoice();
      if (picked) selectedVoice = picked;
    };
    refreshVoice();
    window.speechSynthesis.addEventListener("voiceschanged", refreshVoice);
  }

  // One static line. It has a job to do — tell a visitor the robot is
  // clickable — and a label that retypes itself forever is harder to read,
  // not easier.
  const IDLE_MESSAGE = "Click the AI avatar to open the chat and ask anything about me";
  let statusState = "idle"; // idle | listening | speaking | thinking | error

  function setStatus(state, text) {
    statusState = state;
    setMood(state);
    statusEl.textContent = state === "idle" ? IDLE_MESSAGE : text;
  }

  let currentAudio = null;

  function playAudioReply(src) {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    window.speechSynthesis?.cancel();

    const audio = new Audio(src);
    currentAudio = audio;

    // Same status transitions as the browser voice, so the avatar's mouth
    // animates either way.
    audio.addEventListener("play", () => {
      setTalking(true);
      setStatus("speaking", "Speaking...");
    });
    const done = () => {
      setTalking(false);
      setStatus("idle");
      currentAudio = null;
    };
    audio.addEventListener("ended", done);
    audio.addEventListener("error", done);

    audio.play().catch(() => {
      // Autoplay blocked until the visitor interacts — read it out instead.
      done();
    });
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = selectedVoice || pickMaleVoice();
    if (voice) utterance.voice = voice;

    // Natural pitch, a touch under normal speed. Clearest to follow, and the
    // thing people actually want from a voice that reads paragraphs aloud.
    utterance.pitch = 1;
    utterance.rate = 0.95;
    utterance.onstart = () => {
      setTalking(true);
      setStatus("speaking", "Speaking...");
    };
    utterance.onend = () => {
      setTalking(false);
      setStatus("idle");
    };
    utterance.onerror = () => {
      setTalking(false);
      setStatus("idle");
    };
    window.speechSynthesis.speak(utterance);
  }

  async function sendMessage(message) {
    if (!message.trim()) return;
    addMessage("user", message);
    chatInput.value = "";
    setStatus("thinking", "Thinking...");

    const profile = loadProfile();
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: profileToText(profile),
          message,
          history,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      history.push({ role: "user", content: message });
      history.push({ role: "assistant", content: data.reply });
      history = history.slice(-16);

      const botEl = addMessage("bot", data.reply);
      addAttachments(botEl, attachmentsFor(message, data.reply));

      // The server sends audio when a hosted voice is configured; otherwise
      // we fall back to the browser's own speech, which is whatever that
      // visitor's machine happens to ship.
      if (data.audio) playAudioReply(data.audio);
      else speak(stripMarkup(data.reply));
    } catch (err) {
      addMessage("error", "Something went wrong talking to the AI. Is the server running?");
      setStatus("idle");
      console.error(err);
    }
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(chatInput.value);
  });

  // The chat lives in a panel that the avatar opens. Anything that can open it
  // goes through one function so focus handling stays in a single place.
  function openChat() {
    heroChat.classList.add("open");
    if (window.Avatar) window.Avatar.hop();
    if (!profileScreen.classList.contains("hidden")) return;
    chatInput.focus();
  }

  function closeChat() {
    heroChat.classList.remove("open");
  }

  robot.addEventListener("click", openChat);
  robot.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openChat();
    }
  });

  document.getElementById("open-chat-btn")?.addEventListener("click", openChat);
  if (location.hash === "#chat") openChat();
  document.getElementById("close-chat-btn")?.addEventListener("click", closeChat);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && heroChat.classList.contains("open") && !document.querySelector(".demo-overlay")) {
      closeChat();
    }
  });

  // Starter questions — these fill the box and send, so a visitor who doesn't
  // know what to ask still sees retrieval working.
  document.querySelectorAll(".suggestions [data-ask]").forEach((btn) => {
    btn.addEventListener("click", () => sendMessage(btn.dataset.ask));
  });

  // --- Voice input (Web Speech API) ---
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognizer = null;
  let listening = false;

  if (SpeechRecognition) {
    recognizer = new SpeechRecognition();
    recognizer.lang = "en-US";
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 1;

    recognizer.onstart = () => {
      listening = true;
      micBtn.classList.add("active");
      robot.classList.add("listening");
      setStatus("listening", "Listening...");
    };
    recognizer.onend = () => {
      listening = false;
      micBtn.classList.remove("active");
      robot.classList.remove("listening");
      if (statusState === "listening") setStatus("idle");
    };
    recognizer.onerror = (e) => {
      console.error("Speech recognition error:", e.error);
      setStatus("error", "Didn't catch that — try again");
    };
    recognizer.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      sendMessage(transcript);
    };

    micBtn.addEventListener("click", () => {
      if (listening) {
        recognizer.stop();
      } else {
        recognizer.start();
      }
    });
  } else {
    micBtn.disabled = true;
    micBtn.title = "Voice input isn't supported in this browser";
  }

  // --- Projects (rendered from the same chunks the RAG pipeline retrieves from) ---
  // Static icon markup — these never contain project data, so assigning them as
  // markup is safe; anything coming from the API is set via textContent below.
  const svg = (paths) =>
    `<svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  const ARROW_SVG =
    '<svg class="action-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>';

  // Maps a project chunk id (substring match) to the write-ups worth linking to
  // from its card. These point at the Lark wiki rather than copies hosted here,
  // so the source of truth stays behind the workspace's own access control.
  const PROJECT_LINKS = [
    {
      match: "alert-incident-response",
      href: "/alert-incident-response/flowchart.html",
      label: "How it works (flow chart)",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "alert-incident-response",
      href: "/alert-incident-response/documentation.html",
      label: "Documentation",
      icon: svg('<path d="M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z" /><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 11h8M8 15h5" />'),
    },
    {
      match: "web-recording-analyst",
      href: "/web-recording-analyst-docs.html",
      label: "Documentation & flow chart",
      icon: svg('<path d="M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z" /><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 11h8M8 15h5" />'),
    },
    {
      match: "provider-test-automation",
      href: "/provider-test-automation-flowchart.html",
      label: "How it works (flowchart)",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "provider-test-automation",
      href: "/provider-test-automation-docs.html",
      label: "Documentation",
      icon: svg('<path d="M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z" /><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 11h8M8 15h5" />'),
    },
    {
      match: "ai-avatar-app",
      href: "/ai-avatar-flowchart.html",
      label: "How it works (flowchart)",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "ai-avatar-app",
      href: "/ai-avatar-docs.html",
      label: "Documentation",
      icon: svg('<path d="M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z" /><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 11h8M8 15h5" />'),
    },
    {
      match: "emergency-flow-automation",
      href: "https://casinoplus.sg.larksuite.com/wiki/WzB9wQGljigiHEklAjOlrKYMgJg",
      label: "Architecture & deployment",
      icon: svg('<path d="m12 2 9 5v10l-9 5-9-5V7z" /><path d="m12 7 4.5 2.5v5L12 17l-4.5-2.5v-5z" />'),
    },
    {
      match: "emergency-flow-automation",
      href: "https://casinoplus.sg.larksuite.com/wiki/QdJqwAf8Uiz4q6kQxeylJKBmg1b",
      label: "Features & demos",
      icon: svg('<rect x="4" y="7" width="16" height="13" rx="3" /><path d="M12 3v4M9 13h.01M15 13h.01M9.5 17h5" />'),
    },
    {
      match: "automation-monitoring-encoders",
      href: "https://casinoplus.sg.larksuite.com/wiki/DqIawgsZCinF4BknovDl2iLMgff",
      label: "How it works & deployment",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "automation-monitoring-encoders",
      href: "https://casinoplus.sg.larksuite.com/wiki/XtHhwrUNri40VJk45nMlbPBogkh",
      label: "Project planning",
      icon: svg('<path d="M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1z" /><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 11h8M8 15h5" />'),
    },
    {
      match: "lark-jenkins-deployment-automation",
      href: "https://casinoplus.sg.larksuite.com/docx/XUFodYiP9owEhBxjphqlbEnIgQh",
      label: "How it works & deployment",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "pc-automation-hourly",
      href: "https://casinoplus.sg.larksuite.com/docx/BjXcdtwp8opTH1xOjTTltma8g8c",
      label: "How it works",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "pc-automation-hourly",
      href: "https://casinoplus.sg.larksuite.com/docx/XadMdGQPTozRQyxIrJ5lPo0Bg2f",
      label: "Setup & configuration",
      icon: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" />'),
    },
    {
      match: "alert-triggered-testing",
      href: "https://casinoplus.sg.larksuite.com/docx/Gtivd1I5ho2DCwxmfEslmaKPgic",
      label: "How it works & deployment",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
    {
      match: "ai-video-reels",
      href: "https://casinoplus.sg.larksuite.com/docx/EZned6s5eoaBYuxIZffl7epXgUc",
      label: "How it works & deployment",
      icon: svg('<rect x="3" y="4" width="7" height="6" rx="1.5" /><rect x="14" y="14" width="7" height="6" rx="1.5" /><path d="M6.5 10v4a3 3 0 0 0 3 3H14" />'),
    },
  ];

  // Demo clip per project. The files live in public/media/ and are served off
  // the CDN, so they never enter the serverless function bundle.
  const PROJECT_DEMO = [
    {
      match: "web-recording-analyst",
      src: "/media/web-recording-analyst.mp4",
      label: "Watch demo",
    },
    {
      match: "provider-test-automation",
      src: "/media/provider-test-automation.mp4",
      label: "Watch demo",
    },
    {
      match: "ai-avatar-app",
      src: "/media/ai-avatar-app.mp4",
      label: "Watch demo",
    },
    {
      match: "automation-monitoring-encoders",
      src: "/media/automation-monitoring-encoders.mp4",
      label: "Watch demo",
    },
    {
      match: "emergency-flow-automation",
      src: "/media/emergency-flow-automation.mp4",
      label: "Watch demo",
    },
    {
      match: "lark-jenkins-deployment-automation",
      src: "/media/lark-jenkins-deployment-automation.mp4",
      label: "Watch demo",
    },
    {
      match: "pc-automation-hourly",
      src: "/media/pc-automation-hourly-part1.mp4",
      label: "Watch demo — part 1",
    },
    {
      match: "pc-automation-hourly",
      src: "/media/pc-automation-hourly-part2.mp4",
      label: "Watch demo — part 2",
    },
    {
      match: "alert-triggered-testing",
      src: "/media/alert-triggered-testing.mp4",
      label: "Watch demo",
    },
    {
      match: "ai-video-reels",
      src: "/media/ai-video-reels.mp4",
      label: "Watch demo",
    },
  ];

  // One throwaway lightbox per click — nothing worth keeping in the DOM between
  // views, and a fresh <video> avoids having to reset playback state.
  function openDemo(src, kind) {
    const overlay = document.createElement("div");
    overlay.className = "demo-overlay";
    overlay.innerHTML = '<button class="demo-close" type="button" aria-label="Close">&times;</button>';

    if (kind === "embed") {
      // A hosted player (Loom), not a file we serve — it has to be an iframe.
      const frame = document.createElement("iframe");
      frame.src = src;
      frame.allow = "autoplay; fullscreen; picture-in-picture";
      frame.allowFullscreen = true;
      frame.title = "Project demo";
      overlay.appendChild(frame);
    } else if (kind === "image") {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      overlay.appendChild(img);
    } else {
      const video = document.createElement("video");
      video.src = src;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      overlay.appendChild(video);
    }

    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    function close() {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.classList.contains("demo-close")) close();
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
  }

  // A diagram rendered inline in the card. Clicking it opens the same lightbox
  // the demo videos use, since these are dense enough to need full screen.
  const PROJECT_IMAGE = [
    {
      match: "alert-incident-response",
      src: "/media/alert-incident-response-flow.png",
      caption: "Process flow",
      alt: "Flow from an alert arriving to a decision: dedupe and parse, close on recovery, reply still firing on a repeat, open one incident, then page at once or wait for the check person; a normal reply resolves without a page, and a passed clock pages on-call.",
    },
    {
      match: "web-recording-analyst",
      src: "/media/web-recording-analyst-flow.png",
      caption: "Process flow",
      alt: "Flow chart in three lanes: the test automation uploads a recording, the server checks the upload token, stores the video and cuts frames in the background, then a reviewer opens the link, logs in with Lark and asks the assistant about the run.",
    },
    {
      match: "provider-test-automation",
      src: "/media/provider-test-automation-flow.png",
      caption: "Process flow",
      alt: "Flow: a listener reads an alert card from the Lark group and calls a runner, which logs in, opens the game, checks it loaded, places a bet and compares the balance with help from a vision model, posts an early report card, confirms the bet record, and finishes the card with a summary and a recording.",
    },
    {
      match: "ai-avatar-app",
      src: "/media/ai-avatar-app-flow.png",
      caption: "Process flow",
      alt: "Request flow: the browser sends a question to the chat endpoint, which builds a search query, retrieves the closest chunks from an in-memory index built at startup, assembles the prompt, asks Claude with Groq as fallback, optionally adds an ElevenLabs voice, and returns the reply for the browser to speak.",
    },
    {
      match: "lark-jenkins-deployment-automation",
      src: "/media/lark-jenkins-deployment-automation-flow.png",
      caption: "Process flow",
      alt: "Pipeline process flow: Lark chat triggers Jenkins, which tests, promotes, deploys to dev, waits for approval, then deploys to prod.",
    },
    {
      match: "emergency-flow-automation",
      src: "/media/emergency-flow-automation-flow.png",
      caption: "Process flow",
      alt: "Architecture: Lark cloud pushes events over TLS to nginx, which proxies to a uvicorn and FastAPI service; that service calls out to Groq, Anthropic and the Lark Open Platform.",
    },
    {
      match: "automation-monitoring-encoders",
      src: "/media/automation-monitoring-encoders-flow.png",
      caption: "Process flow",
      alt: "Architecture: a cron-scheduled monitor curls every encoder and fills per-studio spreadsheets, while an always-on Lark bot answers mention commands; both share a run-state file.",
    },
    {
      match: "pc-automation-hourly",
      src: "/media/pc-automation-hourly-flow.png",
      caption: "Process flow",
      alt: "Architecture: a paired Android phone supplies OTP and wallet payments over adb, a scheduled orchestrator on the Mac drives one Chrome session through the web app, and results go out to the shared drive and group chat.",
    },
    {
      match: "ai-video-reels",
      src: "/media/ai-video-reels-flow.png",
      caption: "Process flow",
      alt: "Pipeline: Claude writes the script, picks the footage and reviews the result, while local stages synthesise narration, align word timings, cut and caption the video; a Lark card then gates publishing to Instagram behind a button press.",
    },
    {
      match: "alert-triggered-testing",
      src: "/media/alert-triggered-testing-flow.png",
      caption: "Process flow",
      alt: "Architecture: a Grafana alert rule posts a webhook over a private mesh network to an n8n workflow on a Mac, which calls a local trigger endpoint that launches the browser automation and reports to chat.",
    },
  ];

  // Tech chips per project — every entry appears verbatim in that project's
  // write-up; this only controls which ones get surfaced as chips.
  const PROJECT_STACK = [
    {
      match: "alert-incident-response",
      stack: ["Python", "FastAPI", "SQLite", "PagerDuty", "Zoho Flow", "Lark / Feishu", "Claude", "Docker", "nginx"],
    },
    {
      match: "web-recording-analyst",
      stack: ["Python", "FastAPI", "SQLAlchemy", "SQLite", "ffmpeg", "Claude", "Groq", "Lark OAuth", "nginx", "systemd"],
    },
    {
      match: "provider-test-automation",
      stack: ["Python", "SeleniumBase", "Playwright", "Midscene.js", "Gemini", "Claude", "adb / Android", "scrcpy", "ffmpeg", "Lark / Feishu", "macOS"],
    },
    {
      match: "ai-avatar-app",
      stack: ["Node.js", "Express", "RAG", "Transformers.js", "Claude", "Groq", "ElevenLabs", "Web Speech API", "Vercel"],
    },
    {
      match: "emergency-flow-automation",
      stack: ["Python", "FastAPI", "Claude", "Lark / Feishu", "Alibaba Cloud ECS", "nginx", "systemd", "Jenkins"],
    },
    {
      match: "automation-monitoring-encoders",
      stack: ["Python", "Lark / Feishu", "cron", "systemd", "Linux", "REST APIs", "Lark Sheets"],
    },
    {
      match: "lark-jenkins-deployment-automation",
      stack: ["Jenkins", "Groovy", "Python", "FastAPI", "Lark / Feishu", "Claude", "MCP", "WebSocket", "systemd", "Git"],
    },
    {
      match: "pc-automation-hourly",
      stack: ["Python", "SeleniumBase", "Playwright", "adb / Android", "scrcpy", "ffmpeg", "Claude", "Lark / Feishu", "launchd", "macOS"],
    },
    {
      match: "alert-triggered-testing",
      stack: ["Grafana", "Prometheus", "Pushgateway", "n8n", "Docker", "Tailscale", "Python", "Midscene.js", "SeleniumBase", "Claude", "Lark / Feishu"],
    },
    {
      match: "ai-video-reels",
      stack: ["Python", "FastAPI", "Claude", "ffmpeg", "Whisper", "Kokoro TTS", "Lark / Feishu", "Instagram Graph API"],
    },
  ];

  function renderProjectCard(project) {
    const card = document.createElement("article");
    card.className = "project-card";

    const title = document.createElement("h3");
    title.className = "project-title";
    title.textContent = project.title;
    card.appendChild(title);

    // The write-up is markdown separated by blank lines — keep those as real
    // paragraphs instead of collapsing the whole file into one wall of text.
    const body = document.createElement("div");
    body.className = "project-body";
    for (const para of String(project.text || "").split(/\n\s*\n/)) {
      const text = para.trim();
      if (!text) continue;
      const p = document.createElement("p");
      p.textContent = text;
      body.appendChild(p);
    }
    card.appendChild(body);

    const image = PROJECT_IMAGE.find((m) => project.id && project.id.includes(m.match));
    if (image) {
      const figure = document.createElement("figure");
      figure.className = "project-figure";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "project-figure-btn";
      btn.title = "Click to view full screen";
      const img = document.createElement("img");
      img.src = image.src;
      img.alt = image.alt || "";
      img.loading = "lazy";
      btn.appendChild(img);
      btn.addEventListener("click", () => openDemo(image.src, "image"));

      // Caption first: the diagrams differ in aspect ratio, so a caption below
      // the image lands at a different height on every card. Above the image it
      // sits on the row boundary the subgrid already aligns.
      const caption = document.createElement("figcaption");
      caption.textContent = image.caption || "";
      figure.appendChild(caption);
      figure.appendChild(btn);
      card.appendChild(figure);
    }

    const stackEntry = PROJECT_STACK.find((s) => project.id && project.id.includes(s.match));
    if (stackEntry) {
      const stack = document.createElement("div");
      stack.className = "project-stack";
      for (const tech of stackEntry.stack) {
        const chip = document.createElement("span");
        chip.textContent = tech;
        stack.appendChild(chip);
      }
      card.appendChild(stack);
    }

    const links = PROJECT_LINKS.filter((l) => project.id && project.id.includes(l.match));
    const demos = PROJECT_DEMO.filter((d) => project.id && project.id.includes(d.match));
    if (links.length || demos.length) {
      const actions = document.createElement("div");
      actions.className = "project-actions";
      for (const linkInfo of links) {
        const a = document.createElement("a");
        a.href = linkInfo.href;
        a.target = "_blank";
        a.rel = "noopener";
        a.className = "project-action";
        a.innerHTML = linkInfo.icon;
        const label = document.createElement("span");
        label.textContent = linkInfo.label;
        a.appendChild(label);
        a.insertAdjacentHTML("beforeend", ARROW_SVG);
        actions.appendChild(a);
      }
      for (const demo of demos) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "project-action";
        btn.innerHTML = svg('<circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l6-3.5z" />');
        const label = document.createElement("span");
        label.textContent = demo.label || "Watch demo";
        btn.appendChild(label);
        btn.addEventListener("click", () => openDemo(demo.src, demo.kind));
        actions.appendChild(btn);
      }
      card.appendChild(actions);
    }

    return card;
  }

  async function loadProjects() {
    const grid = document.getElementById("projects-grid");
    if (!grid) return;
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.projects) || !data.projects.length) {
        grid.innerHTML = '<p class="about-loading">No projects indexed yet — check server/data/.</p>';
        return;
      }
      grid.innerHTML = "";
      projectCatalog = data.projects;
      for (const project of data.projects) {
        grid.appendChild(renderProjectCard(project));
      }
    } catch (err) {
      grid.innerHTML = '<p class="about-loading">Couldn\'t load projects. Is the server running?</p>';
      console.error(err);
    }
  }

  // --- Init ---
  // The profile fields ship with default values (e.g. from a resume) baked into
  // the HTML. If nothing's saved yet, adopt those defaults automatically so the
  // chat box — not the edit form — is what's waiting at #chat-section.
  if (!loadProfile()) {
    const profile = { name: nameInput.value.trim(), facts: factsInput.value.trim() };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }

  // The profile is per-visitor localStorage, so an edit only ever changes what
  // that one browser sees — but on a public portfolio a visible "Edit profile"
  // button invites strangers to put words in the avatar's mouth and screenshot
  // it. Hide the control unless the URL asks for it: ?edit=1
  if (!new URLSearchParams(location.search).has("edit")) {
    editProfileBtn.hidden = true;
  }
  showChatScreen();
  loadProjects();
  setStatus("idle");
})();
