const socket = io();

// ===============================
// REFERÊNCIAS DE VÍDEO (DOUBLE BUFFER)
// ===============================
const videoA = document.getElementById("videoA");
const videoB = document.getElementById("videoB");

let activeVideo = videoA;
let idleVideo = videoB;
let currentSrc = null;

// ===============================
// VIDEO MAP
// ===============================
const VIDEO_MAP = {
  IDLE: "../assets/videos/1-idle.mp4",
  CADASTRO: "../assets/videos/2-cadastro.mp4",

  QUESTION_0: "../assets/videos/3-question-1.mp4",
  QUESTION_1: "../assets/videos/3-question-2.mp4",
  QUESTION_2: "../assets/videos/3-question-3.mp4",

  ESTRELA: "../assets/videos/4-Cafe-Estrela.mp4",
  CHAMA: "../assets/videos/4-Cafe-Fogo.mp4",
  LUA: "../assets/videos/4-Cafe-Lua.mp4",
  OLHO: "../assets/videos/4-Cafe-Olho.mp4",
  FLOR: "../assets/videos/4-Cafe-Flor.mp4",
  PASSARO: "../assets/videos/4-Cafe-Passaro.mp4"
};


// ===============================
// DOUBLE BUFFER VIDEO SWITCH
// ===============================
function playVideo(src, options = {}) {
  if (!src) return;

  const force = options.force === true;

  if (!force && currentSrc === src) return;
  currentSrc = src;

  console.log("📹 Playing video:", src);

  // Limpar listeners antigos para evitar memory leaks
  idleVideo.oncanplay = null;
  idleVideo.onended = null;
  activeVideo.onended = null;
  activeVideo.removeEventListener("timeupdate", activeVideo._handleTimeUpdate);
  activeVideo.removeEventListener("ended", activeVideo._handleVideoEnded);

  idleVideo.src = src;
  idleVideo.currentTime = 0;
  idleVideo.load();

  idleVideo.oncanplay = () => {
    console.log("✅ Video ready to play:", src);
    idleVideo.oncanplay = null;

    activeVideo.pause();

    idleVideo.play().catch((err) => {
      console.error("❌ Error playing video:", err);
    });

    idleVideo.classList.add("active");
    activeVideo.classList.remove("active");

    const temp = activeVideo;
    activeVideo = idleVideo;
    idleVideo = temp;

    console.log("🔄 Swapped video buffers, activeVideo is now playing");

    // Pausar bem antes do final para evitar tela preta
    const freezeBeforeEnd = options.freezeBeforeEnd ?? 0.30;

    // Criar handlers nomeados para poder remover depois
    const handleTimeUpdate = () => {
      if (
        activeVideo.duration &&
        activeVideo.currentTime >= activeVideo.duration - freezeBeforeEnd
      ) {
        console.log("⏸️ Pausing video antes do final (frame congelado)");
        activeVideo.pause();
        activeVideo.removeEventListener("timeupdate", handleTimeUpdate);
        activeVideo.removeEventListener("ended", handleVideoEnded);
        
        // Limpar referências
        activeVideo._handleTimeUpdate = null;
        activeVideo._handleVideoEnded = null;
        
        if (options.onEnd) {
          console.log("🔚 Executing onEnd callback");
          options.onEnd();
        }
        
        console.log("📡 LED: Emitting video:ended event");
        // Notificar o tablet que o vídeo acabou
        socket.emit("video:ended");
      }
    };

    const handleVideoEnded = () => {
      console.log("⚠️ Video reached end, pausing immediately");
      activeVideo.pause();
      activeVideo.currentTime = activeVideo.duration - 0.1;
      activeVideo.removeEventListener("timeupdate", handleTimeUpdate);
      activeVideo.removeEventListener("ended", handleVideoEnded);
      
      // Limpar referências
      activeVideo._handleTimeUpdate = null;
      activeVideo._handleVideoEnded = null;
      
      if (options.onEnd) {
        console.log("🔚 Executing onEnd callback (ended event)");
        options.onEnd();
      }
      
      console.log("📡 LED: Emitting video:ended event (from ended handler)");
      // Notificar o tablet que o vídeo acabou
      socket.emit("video:ended");
    };

    // Guardar referências para poder remover depois
    activeVideo._handleTimeUpdate = handleTimeUpdate;
    activeVideo._handleVideoEnded = handleVideoEnded;

    activeVideo.addEventListener("timeupdate", handleTimeUpdate);
    activeVideo.addEventListener("ended", handleVideoEnded);
  };
}


// ===============================
// SOCKET
// ===============================
socket.on("state:update", (state) => {

  document.querySelectorAll(".state").forEach(el => {
    el.classList.toggle("active", el.dataset.state === state.current);
  });

  switch (state.current) {

    case "IDLE":
  resetResultadoLED();
  // Mostrar vídeos novamente
  videoA.style.display = "";
  videoB.style.display = "";
  playVideo(VIDEO_MAP.IDLE, { force: true });
  break;


    case "CADASTRO":
  resetResultadoLED();
  // Mostrar vídeos novamente
  videoA.style.display = "";
  videoB.style.display = "";
  playVideo(VIDEO_MAP.CADASTRO, { force: true });
  break;

    case "QUESTION":
      // Mostrar vídeos novamente
      videoA.style.display = "";
      videoB.style.display = "";
      const questionVideoKey = `QUESTION_${state.questionIndex}`;
      if (!VIDEO_MAP[questionVideoKey]) {
        console.error("❌ Video not found for question:", questionVideoKey);
        break;
      }
      playVideo(VIDEO_MAP[questionVideoKey], { freezeBeforeEnd: 0.5 });
      break;

    case "SYMBOL":
      break;

    case "RESULTADO":
  const symbolId = state.selectedSymbol?.id;
  
  if (!symbolId || !VIDEO_MAP[symbolId]) {
    console.error("❌ Invalid symbol ID for RESULTADO:", symbolId);
    console.log("Available symbols:", Object.keys(VIDEO_MAP));
    break;
  }
  
  console.log("🎬 Playing RESULTADO video for symbol:", symbolId);
  
  // Mostrar vídeos
  videoA.style.display = "";
  videoB.style.display = "";
  
  playVideo(
    VIDEO_MAP[symbolId],
    {
      onEnd: () => {
        console.log("✅ RESULTADO video finished, paused on last frame");
        // Não renderiza novamente aqui - já foi feito abaixo
      }
    }
  );

  renderResultadoLED(state.resultado);
  break;




    case "QRCODE":
      resetResultadoLED();
      // Pausar e ocultar vídeos
      videoA.pause();
      videoB.pause();
      videoA.style.display = "none";
      videoB.style.display = "none";
      console.log("📱 Entering QRCODE state - videos hidden");
      break;
  }
});


// ===============================
// RESULTADO (texto)
// ===============================
function renderResultadoLED(resultado) {
  if (!resultado) {
    console.warn("⚠️ No resultado data to render");
    return;
  }

  console.log("🎯 renderResultadoLED called with:", resultado);
  console.log("🎯 resultado.nome:", resultado.nome);
  console.log("🎯 resultado.mensagemPrincipal:", resultado.mensagemPrincipal);
  console.log("🎯 resultado.imagem:", resultado.imagem);

  const mensagemEl = document.getElementById("resultado-mensagem");

  if (!mensagemEl) {
    console.error("❌ resultado-mensagem element not found");
    return;
  }

  // Renderizar conteúdo
  mensagemEl.innerHTML = `
    <div class="resultado-content">
      <h1 class="resultado-nome">${resultado.nome || ""}</h1>
      
      <div class="resultado-mensagem-principal">
        <p>${resultado.mensagemPrincipal || ""}</p>
      </div>

      <div class="resultado-imagem">
        <img src="${resultado.imagem || '../assets/img/default-resultado.png'}" alt="Resultado">
      </div>
    </div>
  `;

  // Mostrar imagem top após 5 segundos com slide down
  setTimeout(() => {
    const topImage = document.querySelector(".resultado-top-image");
    if (topImage) {
      topImage.classList.add("show");
      console.log("🎬 Top image slide down animation started");
    }
  }, 5000);

  // Iniciar animação do texto após 22 segundos - entrada única com fade in
  setTimeout(() => {
    mensagemEl.classList.add("show");
    console.log("🎬 Resultado text fade in animation started");
  }, 22000);
}

// ===============================
// QR CODE DISPLAY
// ===============================
socket.on("qrcode:generated", (qrcodeData) => {
  console.log("📱 Received QR code from tablet");
  console.log("📍 Full QR code data:", qrcodeData);
  console.log("📍 QR base64 length:", qrcodeData.qrCode?.length || "undefined");
  console.log("📍 QR code data:", {
    url: qrcodeData.url,
    nome: qrcodeData.nome,
    simbolo: qrcodeData.simbolo
  });

  // Pequeno delay para garantir que o DOM e o estado foram atualizados
  setTimeout(() => {
    displayQRCodeLED(qrcodeData.qrCode);
  }, 100);
});

function displayQRCodeLED(qrCodeBase64) {
  console.log("🔍 displayQRCodeLED called with base64 length:", qrCodeBase64?.length || "undefined");
  
  // Verificar todos os elementos qrcode
  const allQRElements = document.querySelectorAll("[id*='qrcode']");
  console.log("🔍 All QR elements found:", allQRElements.length);
  allQRElements.forEach((el, idx) => {
    console.log(`  [${idx}] ID: ${el.id}, Parent: ${el.parentElement?.className || 'none'}, Display: ${window.getComputedStyle(el).display}`);
  });
  
  const qrcodeDisplay = document.getElementById("led-qrcode-display");
  console.log("🔍 led-qrcode-display found:", !!qrcodeDisplay);
  
  if (!qrcodeDisplay) {
    console.error("❌ LED QR code display element not found");
    return;
  }

  // Verificar se o elemento está visível
  const computedStyle = window.getComputedStyle(qrcodeDisplay);
  console.log("🔍 Element computed style - display:", computedStyle.display, "visibility:", computedStyle.visibility);
  
  // Verificar a seção pai
  const qrcodeSection = qrcodeDisplay.closest(".state[data-state='QRCODE']");
  console.log("🔍 QRCODE section found:", !!qrcodeSection);
  if (qrcodeSection) {
    console.log("🔍 QRCODE section active:", qrcodeSection.classList.contains("active"));
  }

  // Limpar conteúdo anterior
  qrcodeDisplay.innerHTML = "";

  // Criar elemento img
  const img = document.createElement("img");
  img.src = qrCodeBase64;
  img.alt = "QR Code";
  img.style.animation = "slideUpFade 1s ease-in-out forwards";

  qrcodeDisplay.appendChild(img);
  console.log("✅ QR code image appended to container");
  console.log("✅ Container children count:", qrcodeDisplay.children.length);
}

function resetResultadoLED() {
  const titleEl = document.getElementById("resultado-title");
  const mensagemEl = document.getElementById("resultado-mensagem");
  const topImageEl = document.querySelector(".resultado-top-image");

  if (titleEl) titleEl.innerText = "";
  if (mensagemEl) {
    mensagemEl.innerHTML = "";
    mensagemEl.classList.remove("show");
  }
  if (topImageEl) {
    topImageEl.classList.remove("show");
  }
}
