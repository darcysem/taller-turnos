import mongoose from 'mongoose';
import express from 'express';
import path from 'path';
import bodyParser from 'body-parser';
import { fileURLToPath } from 'url';

// Rutas
import mecanicoRoutes from './routes/mecanicoRoutes.js';
// import turnoRoutes from './routes/turnoRoutes.js';
import clienteRoutes from './routes/clienteRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js'; // Nuevas rutas de tickets
import estadoRoutes from './routes/estadoRoutes.js';
console.log("✅ estadoRoutes cargado correctamente");

// Services
import ColaService from './Services/ColaService.js';

import { Mecanico } from './models/Mecanico.js';

const app = express();
const PORT = 3000;


app.get('/api/mecanicos', async (req, res) => {
  try {
    const mecanicos = await Mecanico.find();
    res.json(mecanicos);
  } catch (error) {
    console.error('Error en API mecánicos:', error);
    res.status(500).json({ error: 'Error al obtener mecánicos' });
  }
});


// Configuración de paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// URL de conexión
const uri = "mongodb+srv://ingdarcyembus_db_user:8Y6QXJ9DazJLw88w@bdtallermecanico.koje0pu.mongodb.net/mibasededatos?retryWrites=true&w=majority&appName=bdtallermecanico";

// Middlewares
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json()); // Para parsear application/json
app.use(express.static(path.join(__dirname, "public")));

// Motor de vistas
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Rutas principales
//app.use("/", turnoRoutes); // Mantenemos temporalmente las rutas antiguas
app.use("/mecanicos", mecanicoRoutes);
app.use("/cliente", clienteRoutes);
app.use("/tickets", ticketRoutes); // Nuevas rutas de tickets
app.use("/estados", estadoRoutes);

// Ruta de inicio - redirigir al dashboard de tickets
app.get("/", (req, res) => {
  res.redirect("/tickets/dashboard");
});

// Ruta de prueba para verificar que todo funciona
app.get("/health", (req, res) => {
  res.json({ 
    status: "OK", 
    message: "Sistema de Taller funcionando",
    timestamp: new Date().toISOString()
  });
});

// En app.js, después de la ruta /api/mecanicos, agregar:

// Ruta API para mecánicos con información detallada
app.get('/api/mecanicos-detallados', async (req, res) => {
  try {
    const Mecanico = (await import('./models/Mecanico.js')).Mecanico;
    const SesionTrabajo = (await import('./models/SesionTrabajo.js')).SesionTrabajo;
    
    const mecanicos = await Mecanico.find();
    
    // Obtener información detallada de sesiones para cada mecánico
    const mecanicosConDetalles = await Promise.all(
      mecanicos.map(async (mecanico) => {
        const sesionesActivas = await SesionTrabajo.find({
          mecanico_id: mecanico._id,
          estado: { $in: ['iniciada', 'en_pausa'] }
        }).populate('ticket_id');
        
        // Calcular tiempo restante estimado
        let tiempoRestante = 0;
        let sesionActiva = null;
        
        if (sesionesActivas.length > 0) {
          sesionActiva = sesionesActivas[0];
          const tiempoTranscurrido = (new Date() - new Date(sesionActiva.inicio)) / (1000 * 60); // minutos
          tiempoRestante = Math.max(0, (sesionActiva.tiempo_estimado_min || 25) - tiempoTranscurrido);
        }
        
        return {
          ...mecanico.toObject(),
          sesion_activa: sesionActiva,
          tiempo_restante: Math.ceil(tiempoRestante),
          tiene_sesion_activa: sesionesActivas.length > 0
        };
      })
    );
    
    res.json(mecanicosConDetalles);
  } catch (error) {
    console.error('Error en API mecánicos detallados:', error);
    res.status(500).json({ error: 'Error al obtener mecánicos detallados' });
  }
});

// Manejo de errores 404
app.use((req, res) => {
  res.status(404).render('error', { 
    error: 'Página no encontrada',
    titulo: 'Error 404'
  });
});
// 🔹 Función para iniciar el servidor solo si MongoDB está conectado
async function startServer() {
  try {
    await mongoose.connect(uri);
    console.log("✅ Conectado a MongoDB Atlas");

    // Inicializar la cola desde la base de datos
    await ColaService.inicializarDesdeBD();
    // Después de inicializar la cola, agregar:
setInterval(async () => {
  await ColaService.procesarColaAutomaticamente();
}, 10000); // Procesar cada 10 segundos
    console.log("✅ Cola inicializada desde BD");

    app.listen(PORT, () => {
      console.log(`🚗 Servidor ejecutándose en http://localhost:${PORT}`);
      console.log(`📊 Dashboard: http://localhost:${PORT}/tickets/dashboard`);
      console.log(`🔧 Mecánicos: http://localhost:${PORT}/mecanicos`);
      console.log(`👤 Clientes: http://localhost:${PORT}/cliente`);
    });
  } catch (err) {
    console.error("❌ Error al conectar a MongoDB Atlas:", err);
    process.exit(1); // Sale del proceso si no hay conexión
  }
}

startServer();