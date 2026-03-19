const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const QRCode = require("qrcode");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ===============================
// MIDDLEWARE
// ===============================
app.use(express.json());
app.use(express.static("public"));

// ===============================
// STATIC FILES
// ===============================

// ===============================
// ROUTES
// ===============================

// Endpoint para gerar QR code
app.post("/api/generate-qrcode", async (req, res) => {
  console.log("📨 POST /api/generate-qrcode");
  console.log("📦 Body:", req.body);
  
  try {
    const { nome, data, simbolo } = req.body;

    console.log("📋 Received params:", { nome, data, simbolo });

    // Validar dados
    if (!nome || !data || !simbolo) {
      console.error("❌ Missing fields");
      return res.status(400).json({
        error: "Missing required fields: nome, data, simbolo",
        received: { nome, data, simbolo }
      });
    }

    // Construir URL com parâmetros
    const params = new URLSearchParams({
      nome: nome,
      data: data,
      simbolo: simbolo
    });

    const qrUrl = `https://grifa.digital/oraculocafe/leitura?${params.toString()}`;

    console.log("🔗 QR URL:", qrUrl);

    // Gerar QR code como data URI (imagem em base64)
    const qrCodeDataUri = await QRCode.toDataURL(qrUrl, {
      width: 256,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#FFFFFF"
      },
      errorCorrectionLevel: "H"
    });

    console.log("✅ QR code generated, size:", qrCodeDataUri.length, "bytes");

    res.json({
      success: true,
      qrCode: qrCodeDataUri,
      url: qrUrl
    });

    console.log("📤 QR code sent to client");
  } catch (err) {
    console.error("❌ Error generating QR code:", err);
    console.error("❌ Error stack:", err.stack);
    res.status(500).json({
      error: "Failed to generate QR code",
      details: err.message
    });
  }
});

// ===============================
// SOCKET.IO
// ===============================
let globalState = {
  current: "IDLE",
  questionIndex: 0,
  user: {
    name: "",
    birthDate: ""
  },
  selectedSymbol: null,
  resultado: null // 🔴 NOVO
};


io.on("connection", (socket) => {
  console.log("Cliente conectado:", socket.id);

  // Envia o estado atual ao conectar
  socket.emit("state:update", globalState);

  socket.on("state:change", (data) => {
    globalState = data;
    io.emit("state:update", globalState);
  });

  // Retransmitir QR code para todos os clientes
  socket.on("qrcode:generated", (qrcodeData) => {
    console.log("📱 QR code event received from tablet:", socket.id);
    console.log("📤 Broadcasting QR code to all clients");
    io.emit("qrcode:generated", qrcodeData);
  });

  // Retransmitir evento de vídeo pausado para todos os clientes
  socket.on("video:ended", () => {
    console.log("📹 Video ended event received from LED:", socket.id);
    console.log("📤 Broadcasting video:ended to all clients");
    io.emit("video:ended");
  });

  socket.on("disconnect", () => {
    console.log("Cliente desconectado:", socket.id);
  });
});



// ===============================
// SERVER START
// ===============================
const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
