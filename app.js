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
import clienteRoutes from "./routes/clienteRoutes.js";
import ticketRoutes from "./routes/ticketRoutes.js";

// 🔹 Importar Servicios y Modelos
import ColaService from "./Services/ColaService.js";
import { Mecanico } from "./models/Mecanico.js";

// =======================
// ⚙️ Configuración base
// =======================
const app = express();
const PORT = 3000;

// 🔹 Configuración de paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 🔹 Conexión MongoDB (Corregida en Paso 9 - Error de typo)
const uri =
  "mongodb+srv://ingdarcyembus_db_user:8Y6QXJ9DazJLw88w@bdtallermecanico.koje0pu.mongodb.net/mibasededatos?retryWrites=true&w=majority&appName=bdtallermecanico";

// =======================
// 🧩 Middlewares
// =======================
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json()); // Parsear JSON
app.use(express.static(path.join(__dirname, "public"))); // Archivos estáticos

// =======================
// 🎨 Motor de vistas
// =======================
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// =======================
// 🚦 Rutas principales
// =======================
app.use("/mecanicos", mecanicoRoutes);
app.use("/cliente", clienteRoutes);
app.use("/tickets", ticketRoutes);

// =======================
// 🌐 Rutas API
// =======================

// 🔹 API básica: lista de mecánicos (sin cambios)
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
    // (Optimizada en Paso 3)
    const mecanicosConDetalles = await Mecanico.aggregate([
      // Paso 1: $lookup (JOIN) con SesionTrabajo
      {
        $lookup: {
          from: "sesiontrabajos", // Nombre de la colección en MongoDB
          let: { mecanicoId: "$_id" },
          pipeline: [
            // Buscar solo sesiones activas del mecánico
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$mecanico_id", "$$mecanicoId"] },
                    { $in: ["$estado", ["iniciada", "en_pausa"]] },
                  ],
                },
              },
            },
            { $sort: { inicio: -1 } },
            { $limit: 1 },
            // Incluir info del ticket de esa sesión
            {
              $lookup: {
                from: "tickets",
                localField: "ticket_id",
                foreignField: "_id",
                as: "ticket_info",
              },
            },
            /*
             * =================================================================
             * ⬇️ INICIO DE CÓDIGO CORREGIDO (Error $unwind) ⬇️
             * =================================================================
             */
            // Convertir ticket_info de array a objeto
            {
              $unwind: {
                path: "$ticket_info", // <-- Se añadió el $
                preserveNullAndEmptyArrays: true,
              },
            },
            /*
             * =================================================================
             * ⬆️ FIN DE CÓDIGO CORREGIDO ⬆️
             * =================================================================
             */
          ],
          as: "sesiones_activas_array", // Array temporal
        },
      },
      // Paso 2: $addFields (Crear campos nuevos)
      {
        $addFields: {
          sesion_activa: { $arrayElemAt: ["$sesiones_activas_array", 0] },
          tiene_sesion_activa: {
            $gt: [{ $size: "$sesiones_activas_array" }, 0],
          },
        },
      },
      // Paso 3: $addFields (Calcular tiempo restante)
      {
        $addFields: {
          tiempo_restante: {
            $cond: {
              if: "$tiene_sesion_activa",
              then: {
                $ceil: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        { $ifNull: ["$sesion_activa.tiempo_estimado_min", 25] },
                        {
                          $divide: [
                            { $subtract: [new Date(), "$sesion_activa.inicio"] },
                            60000,
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
              else: 0,
            },
          },
        },
      },
      // Paso 4: $project (Limpieza final)
      {
        $project: {
          sesiones_activas_array: 0,
        },
      },
    ]);

    // Devolver el resultado optimizado
    res.json(mecanicosConDetalles);
  } catch (error) {
    console.error("Error en API mecánicos detallados:", error);
    res.status(500).json({ error: "Error al obtener mecánicos detallados: " + error.message });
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

    // (Eliminado en Paso 6.2, ya no se usa)
    // await ColaService.inicializarDesdeBD();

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
    process.exit(1);
  }
}

startServer();
