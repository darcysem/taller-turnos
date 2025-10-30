// =======================
// 📦 Importaciones
// =======================
import express from "express";
import mongoose from "mongoose";
import path from "path";
import bodyParser from "body-parser";
import { fileURLToPath } from "url";

// 🔹 Importar Rutas
import mecanicoRoutes from "./routes/mecanicoRoutes.js";
// import turnoRoutes from "./routes/turnoRoutes.js"; // Ruta opcional antigua
import clienteRoutes from "./routes/clienteRoutes.js";
import ticketRoutes from "./routes/ticketRoutes.js";
import estadoRoutes from "./routes/estadoRoutes.js";
console.log("✅ estadoRoutes cargado correctamente");

// 🔹 Importar Servicios y Modelos
import ColaService from "./Services/ColaService.js";
import { Mecanico } from "./models/Mecanico.js";


// =======================
// ⚙️ Configuración base
// =======================
const app = express();
const PORT = 3000;

// 🔹 Configuración de paths (reemplazo de __dirname y __filename)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🔹 Conexión MongoDB
const uri = "mongodb+srv://ingdarcyembus_db_user:8Y6QXJ9DazJLw88w@bdtallermecanico.koje0pu.mongodb.net/mibasededatos?retryWrites=true&w=majority&appName=bdtallermecanico";


// =======================
// 🧩 Middlewares
// =======================
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json()); // Parsear JSON (application/json)
app.use(express.static(path.join(__dirname, "public"))); // Archivos estáticos (CSS, JS, imágenes)


// =======================
// 🎨 Motor de vistas
// =======================
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));


// =======================
// 🚦 Rutas principales
// =======================
// app.use("/", turnoRoutes); // Temporalmente desactivada
app.use("/mecanicos", mecanicoRoutes);
app.use("/cliente", clienteRoutes);
app.use("/tickets", ticketRoutes);
app.use("/estados", estadoRoutes);


// =======================
// 🌐 Rutas API
// =======================

// 🔹 API básica: lista de mecánicos
app.get("/api/mecanicos", async (req, res) => {
  try {
    const mecanicos = await Mecanico.find();
    res.json(mecanicos);
  } catch (error) {
    console.error("Error en API mecánicos:", error);
    res.status(500).json({ error: "Error al obtener mecánicos" });
  }
});

// 🔹 API detallada: mecánicos con sesiones activas
app.get("/api/mecanicos-detallados", async (req, res) => {
  try {
    const { Mecanico } = await import("./models/Mecanico.js");
    const { SesionTrabajo } = await import("./models/SesionTrabajo.js");

    const mecanicos = await Mecanico.find();

    const mecanicosConDetalles = await Promise.all(
      mecanicos.map(async (mecanico) => {
        const sesionesActivas = await SesionTrabajo.find({
          mecanico_id: mecanico._id,
          estado: { $in: ["iniciada", "en_pausa"] },
        }).populate("ticket_id");

        let sesionActiva = null;
        let tiempoRestante = 0;

        if (sesionesActivas.length > 0) {
          sesionActiva = sesionesActivas[0];
          const tiempoTranscurrido =
            (new Date() - new Date(sesionActiva.inicio)) / (1000 * 60);
          tiempoRestante = Math.max(
            0,
            (sesionActiva.tiempo_estimado_min || 25) - tiempoTranscurrido
          );
        }

        return {
          ...mecanico.toObject(),
          sesion_activa: sesionActiva,
          tiempo_restante: Math.ceil(tiempoRestante),
          tiene_sesion_activa: sesionesActivas.length > 0,
        };
      })
    );

    res.json(mecanicosConDetalles);
  } catch (error) {
    console.error("Error en API mecánicos detallados:", error);
    res.status(500).json({ error: "Error al obtener mecánicos detallados" });
  }
});


// =======================
// 🏠 Rutas de interfaz
// =======================

// Redirige la raíz al dashboard de tickets
app.get("/", (req, res) => {
  res.redirect("/tickets/dashboard");
});

// Ruta de salud /health
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    message: "Sistema de Taller funcionando",
    timestamp: new Date().toISOString(),
  });
});


// =======================
// ⚠️ Manejo de errores 404
// =======================
app.use((req, res) => {
  res.status(404).render("error", {
    error: "Página no encontrada",
    titulo: "Error 404",
  });
});


// =======================
// 🚀 Inicialización del servidor
// =======================
async function startServer() {
  try {
    await mongoose.connect(uri);
    console.log("✅ Conectado a MongoDB Atlas");

    // Inicializar cola desde la base de datos
    await ColaService.inicializarDesdeBD();
    console.log("✅ Cola inicializada desde BD");

    // Procesar la cola automáticamente cada 10 segundos
    setInterval(async () => {
      await ColaService.procesarColaAutomaticamente();
    }, 10000);

    // Iniciar servidor
    app.listen(PORT, () => {
      console.log(`🚗 Servidor ejecutándose en http://localhost:${PORT}`);
      console.log(`📊 Dashboard: http://localhost:${PORT}/tickets/dashboard`);
      console.log(`🔧 Mecánicos: http://localhost:${PORT}/mecanicos`);
      console.log(`👤 Clientes: http://localhost:${PORT}/cliente`);
    });
  } catch (err) {
    console.error("❌ Error al conectar a MongoDB Atlas:", err);
    process.exit(1); // Detiene el servidor si falla la conexión
  }
}

startServer();
