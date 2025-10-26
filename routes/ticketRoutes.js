import express from 'express';
import {
  crearTicket,
  listarTickets,
  obtenerTicket,
  asignarTicket,
  obtenerDashboard,
  obtenerSugerenciaInicial  // ✅ Importamos la funcion para obtener sugerencias
} from '../controllers/ticketController.js';

const router = express.Router();

// Ruta para mostrar la pagina principal del recepcionista
router.get('/dashboard', async (req, res) => {
  try {
    // Cargamos los modelos necesarios
    const Ticket = (await import('../models/Ticket.js')).Ticket;
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    
    // Obtenemos los ultimos tickets y todos los mecanicos
    const [tickets, mecanicos] = await Promise.all([
      Ticket.find().sort({ fecha_creacion: -1 }).limit(10),
      Mecanico.find()
    ]);

    // Mostramos la pagina con los datos
    res.render('recepcionista', { 
      tickets, 
      mecanicos,
      titulo: 'Dashboard - Sistema de Turnos'
    });
  } catch (error) {
    console.error('Error al cargar dashboard:', error);
    res.status(500).render('error', { error: 'Error al cargar el dashboard' });
  }
});

// Rutas para la API

// Obtener todos los tickets
router.get('/', listarTickets);

// Crear un nuevo ticket
router.post('/', crearTicket);

// Obtener sugerencia de mecanico al inicio
router.get('/sugerencia-inicial', obtenerSugerenciaInicial);

// Obtener datos para el dashboard
router.get('/dashboard/data', obtenerDashboard);

// Asignar un ticket a un mecanico
router.post('/asignar', asignarTicket);

// Obtener un ticket especifico por su ID
router.get('/:id', obtenerTicket);

export default router;