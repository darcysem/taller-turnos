import mongoose from "mongoose";
import express from "express";
import path from "path";
import bodyParser from "body-parser";
import { fileURLToPath } from "url";

// Rutas
import mecanicoRoutes from "./routes/mecanicoRoutes.js";
import turnoRoutes from "./routes/turnoRoutes.js";
import clienteRoutes from "./routes/clienteRoutes.js";

const app = express();
const PORT = 3000;

// Configuración de paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// URL de conexión
const uri = "mongodb+srv://ingdarcyembus_db_user:8Y6QXJ9DazJLw88w@bdtallermecanico.koje0pu.mongodb.net/mibasededatos?retryWrites=true&w=majority&appName=bdtallermecanico";

// Middlewares
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// Motor de vistas
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Rutas principales
app.use("/", turnoRoutes);
app.use("/mecanicos", mecanicoRoutes);
app.use("/cliente", clienteRoutes);

// 🔹 Función para iniciar el servidor solo si MongoDB está conectado
async function startServer() {
  try {
    await mongoose.connect(uri);
    console.log("✅ Conectado a MongoDB Atlas");
    
    app.listen(PORT, () => {
      console.log(`🚗 Servidor ejecutándose en http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("❌ Error al conectar a MongoDB Atlas:", err);
    process.exit(1); // Sale del proceso si no hay conexión
  }
}

startServer();
