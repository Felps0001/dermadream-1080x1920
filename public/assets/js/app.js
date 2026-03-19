const socket = io();

let isRemoteUpdate = false;

socket.on("state:update", (serverState) => {
    isRemoteUpdate = true;

    state.current = serverState.current;
    state.questionIndex = serverState.questionIndex;
    state.user = serverState.user;
    state.selectedSymbol = serverState.selectedSymbol;

    document.querySelectorAll(".state").forEach(el => {
        const isActive = el.dataset.state === state.current;
        el.classList.toggle("active", isActive);
        
        // Esconder conteúdo ao entrar em novo estado (exceto IDLE, RESULTADO e QRCODE)
        if (isActive && state.current !== STATES.IDLE && state.current !== STATES.RESULTADO && state.current !== STATES.QRCODE) {
            el.classList.add("content-hidden");
            console.log("📱 Content hidden for", state.current);
        } else if (isActive && (state.current === STATES.IDLE || state.current === STATES.RESULTADO || state.current === STATES.QRCODE)) {
            el.classList.remove("content-hidden");
            console.log("📱 Content visible for", state.current);
        }
    });

    onEnterState(state.current);

    isRemoteUpdate = false;
});

// Escutar quando o vídeo pausa no LED
socket.on("video:ended", () => {
    console.log("📱 Tablet: Video paused event received");
    
    const activeState = document.querySelector(".state.active");
    const activeStateType = activeState?.dataset.state;
    
    console.log("📱 Active state:", activeStateType);
    console.log("📱 Question index:", state.questionIndex);
    
    if (activeState && activeState.dataset.state === "QUESTION") {
        console.log("📱 Showing question content after video ended");
        activeState.classList.remove("content-hidden");
    } else if (activeState && activeState.dataset.state !== "IDLE") {
        console.log("📱 Showing content for", activeState.dataset.state);
        activeState.classList.remove("content-hidden");
        console.log("📱 Loading hidden, content visible");
    }
});



// ===============================
// STATES
// ===============================
const STATES = {
    IDLE: "IDLE",
    CADASTRO: "CADASTRO",
    QUESTION: "QUESTION",
    SYMBOL: "SYMBOL",
    RESULTADO: "RESULTADO",
    QRCODE: "QRCODE"
};

// ===============================
// STATE GLOBAL
// ===============================
const state = {
    current: STATES.IDLE,

    questionIndex: 0,

    user: {
        name: "",
        birthDate: ""
    },

    selectedSymbol: null,
    resultado: null
};

// ===============================
// STATE CONTROL
// ===============================
function setState(next) {
    state.current = next;

    document.querySelectorAll(".state").forEach(el => {
        const isActive = el.dataset.state === next;
        el.classList.toggle("active", isActive);
        
        // Esconder conteúdo ao entrar em novo estado (exceto IDLE, RESULTADO e QRCODE)
        if (isActive && next !== STATES.IDLE && next !== STATES.RESULTADO && next !== STATES.QRCODE) {
            el.classList.add("content-hidden");
        } else if (isActive && (next === STATES.IDLE || next === STATES.RESULTADO || next === STATES.QRCODE)) {
            el.classList.remove("content-hidden");
        }
    });

    onEnterState(next);

    if (!isRemoteUpdate) {
        socket.emit("state:change", {
            current: state.current,
            questionIndex: state.questionIndex,
            user: state.user,
            selectedSymbol: state.selectedSymbol,
            resultado: state.resultado
        });
    }
}


function onEnterState(stateName) {
    switch (stateName) {

        case STATES.IDLE:
            resetFlow();
            break;

        case STATES.CADASTRO:
            break;

        case STATES.QUESTION:
            // Resetar índice se entrou em QUESTION novamente (nova sessão)
            if (state.questionIndex >= questions.length) {
                state.questionIndex = 0;
            }
            renderQuestion();
            break;

        case STATES.SYMBOL:
            renderSymbols();
            break;

        case STATES.RESULTADO:
            // apenas entra no estado
            break;

        case STATES.QRCODE:
            generateQRCode();
            break;
            
        default:
            console.error("❌ Unknown state:", stateName);
    }
}

// ===============================
// CADASTRO
// ===============================
function saveCadastro() {
    const name = document.getElementById("user-name").value.trim();
    const birth = document.getElementById("user-birth").value;

    if (!name || !birth) {
        alert("Preencha nome e data de nascimento");
        return;
    }

    state.user.name = name;
    state.user.birthDate = birth;

    setState(STATES.QUESTION);
}

// ===============================
// QUESTIONS
// ===============================
const questions = [{
        image: "../assets/img/pergunta-1.png",
        options: ["Radiante", "Silenciosa", "Curiosa", "Concentrada"]
    },
    {
        image: "../assets/img/pergunta-2.png",
        options: ["Oportunidades", "Clareza", "Prosperidade", "Leveza"]
    },
    {
        image: "../assets/img/pergunta-3.png",
        options: ["Carreira", "Autoconfiança", "Relações", "Bem-estar"]
    }
];

function renderQuestion() {
  const q = questions[state.questionIndex];

    if (!q) {
        // escolhe café aleatório
        state.selectedSymbol = getRandomSymbol();

        if (!state.selectedSymbol) {
          console.error("❌ No symbols available");
          return;
        }

        // monta o resultado
        renderResultado();

        // vai direto para o resultado
        setState(STATES.RESULTADO);
        return;
    }

  const options = document.getElementById("question-options");
  if (!options) {
    console.error("❌ question-options container not found");
    return;
  }

  options.innerHTML = "";

  q.options.forEach((text, index) => {
    const btn = document.createElement("button");
    btn.innerText = text;
    btn.classList.add("question-option");
    btn.dataset.index = index;

    btn.addEventListener("click", () => handleAnswer(index, btn));

    options.appendChild(btn);
  });
}


function handleAnswer(selectedIndex, clickedButton) {

  // Remove active de todos
  document.querySelectorAll(".question-option").forEach(btn => {
    btn.classList.remove("active");
  });

  // Ativa somente o clicado
  clickedButton.classList.add("active");

  // Pequeno delay para feedback visual (recomendado)
  setTimeout(() => {
    state.questionIndex++;

    // Ocultar conteúdo da pergunta para nova animação
    const questionState = document.querySelector(".state[data-state='QUESTION']");
    if (questionState) {
      // Resetar animação do círculo de loading clonando o elemento
      const progressCircle = questionState.querySelector(".loading-circle-progress");
      if (progressCircle) {
        const newCircle = progressCircle.cloneNode(true);
        progressCircle.parentNode.replaceChild(newCircle, progressCircle);
      }
      
      questionState.classList.add("content-hidden");
    }

    socket.emit("state:change", {
      current: state.current,
      questionIndex: state.questionIndex,
      user: state.user,
      selectedSymbol: state.selectedSymbol
    });

    // Renderizar a próxima pergunta JÁ com content-hidden
    // Ela só será mostrada quando o vídeo acabar (video:ended)
    renderQuestion();
    const questionState2 = document.querySelector(".state[data-state='QUESTION']");
    if (questionState2) {
      questionState2.classList.add("content-hidden");
    }
  }, 300); // ajuste se quiser
}


// ===============================
// SYMBOLS
// ===============================
const symbols = [
  { id: "ESTRELA", name: "Café Estrela", image: "../assets/img/Cafe-Estrela.png" },
  { id: "CHAMA", name: "Café Chama", image: "../assets/img/Cafe-Fogo.png" },
  { id: "LUA", name: "Café Lua", image: "../assets/img/Cafe-Lua.png" },
  { id: "OLHO", name: "Café Olho", image: "../assets/img/Cafe-Olho.png" },
  { id: "FLOR", name: "Café Flor", image: "../assets/img/Cafe-Flor.png" },
  { id: "PASSARO", name: "Café Pássaro", image: "../assets/img/Cafe-Passaro.png" }
];

// Validar que todos os símbolos têm oracle texts
const missingTexts = symbols.filter(s => !ORACLE_TEXTS[s.id]);
if (missingTexts.length > 0) {
  console.warn("⚠️ Oracle texts missing for symbols:", missingTexts.map(s => s.id));
}

let currentIndex = 0;


function renderSymbols() {
  const container = document.getElementById("symbols");
  
  if (!container) {
    console.error("❌ symbols container not found");
    return;
  }

  // Reset carousel index quando entra no estado SYMBOL
  currentIndex = 0;
  
  container.innerHTML = "";

  symbols.forEach(symbol => {
    const btn = document.createElement("button");
    btn.classList.add("symbol-btn");

    btn.innerHTML = `
      <img src="${symbol.image}" alt="${symbol.name}">
      <span>${symbol.name}</span>
    `;

    btn.onclick = () => selectSymbol(symbol);
    container.appendChild(btn);
  });

  updateCarousel();
}

function updateCarousel() {
  const carousel = document.getElementById("symbols");
  if (!carousel) {
    console.error("❌ carousel not found");
    return;
  }
  
  const itemWidth = 300;
  carousel.style.transform = `translateX(-${currentIndex * itemWidth}px)`;
}

function selectSymbol(symbol) {
  if (!symbol || !symbol.id) {
    console.error("❌ Invalid symbol selected");
    return;
  }
  
  state.selectedSymbol = symbol;
  renderResultado();
  setState(STATES.RESULTADO);
}

// ===============================
// RESULTADO
// ===============================
function renderResultado() {
  if (!state.selectedSymbol) {
    console.error("❌ No symbol selected");
    return;
  }

  const symbolKey = state.selectedSymbol.id;

  const text = ORACLE_TEXTS[symbolKey];
  
  if (!text) {
    console.error("❌ Texto não encontrado para símbolo:", symbolKey);
    return;
  }

  const resultado = {
    nome: `${state.user.name}`,
    mensagemPrincipal: replaceVars(text.mensagemPrincipal),
    imagem: text.imagem || ""
  };

  state.resultado = resultado;
}

function replaceVars(text) {
    if (!text) return "";
    return text
        .replaceAll("[NOME]", state.user.name || "");
}

function flowNext() {
    switch (state.current) {
        case STATES.IDLE:
            setState(STATES.CADASTRO);
            break;
        case STATES.RESULTADO:
            setState(STATES.QRCODE);
            break;
    }
}

function getRandomSymbol() {
  const index = Math.floor(Math.random() * symbols.length);
  return symbols[index];
}

// ===============================
// EVENT LISTENERS
// ===============================

// Carousel navigation e State flow buttons consolidados
document.addEventListener("click", (e) => {
  // Carousel buttons
  if (e.target.classList.contains("next")) {
    currentIndex = (currentIndex + 1) % symbols.length;
    updateCarousel();
    return;
  }

  if (e.target.classList.contains("prev")) {
    currentIndex = (currentIndex - 1 + symbols.length) % symbols.length;
    updateCarousel();
    return;
  }

  // State flow buttons
  if (e.target.hasAttribute("data-next")) {
    flowNext();
    return;
  }

  if (e.target.hasAttribute("data-save-cadastro")) {
    saveCadastro();
    return;
  }

  if (e.target.hasAttribute("data-restart")) {
    setState(STATES.IDLE);
    return;
  }
});

// ===============================
// RESET
// ===============================
function resetInputs() {
    const nameInput = document.getElementById("user-name");
    const birthInput = document.getElementById("user-birth");
    
    if (nameInput) nameInput.value = "";
    if (birthInput) birthInput.value = "";
    
    console.log("🔄 Inputs resetados");
}

function resetFlow() {
    state.questionIndex = 0;
    state.selectedSymbol = null;

    state.user.name = "";
    state.user.birthDate = "";
    
    // Resetar inputs do formulário
    resetInputs();
}

// ===============================
// QRCODE
// ===============================
function generateQRCode() {
  console.log("🔄 generateQRCode() called");
  console.log("📊 Current state.user:", state.user);
  console.log("📊 Current state.selectedSymbol:", state.selectedSymbol);
  
  // Validar dados
  if (!state.user.name || !state.user.birthDate || !state.selectedSymbol) {
    console.error("❌ Missing data for QR code");
    return;
  }

  const qrcodeContainer = document.getElementById("qrcode-container");
  
  if (!qrcodeContainer) {
    console.error("❌ QR code container not found");
    return;
  }

  const payload = {
    nome: state.user.name,
    data: state.user.birthDate,
    simbolo: state.selectedSymbol.id
  };

  // Fazer requisição ao servidor para gerar QR code
  fetch("/api/generate-qrcode", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  })
    .then(response => {
      if (!response.ok) {
        return response.text().then(text => {
          throw new Error(`HTTP ${response.status}: ${text}`);
        });
      }
      return response.json();
    })
    .then(data => {
      if (data.success) {
        socket.emit("qrcode:generated", {
          qrCode: data.qrCode,
          url: data.url,
          nome: payload.nome,
          data: payload.data,
          simbolo: payload.simbolo
        });
      } else {
        throw new Error(data.error || "Unknown error");
      }
    })
    .catch(err => {
      console.error("❌ Error:", err.message);
      qrcodeContainer.innerHTML = `<p style="color: red;">Erro: ${err.message}</p>`;
    });
}