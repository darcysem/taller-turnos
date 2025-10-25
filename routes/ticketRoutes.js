import express from 'express';
import {
  crearTicket,
  listarTickets,
  obtenerTicket,
  asignarTicket,
  obtenerDashboard,
  obtenerSugerenciaInicial  // ✅ Asegurar que está importada
} from '../controllers/ticketController.js';

const router = express.Router();

// Ruta para el dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const Ticket = (await import('../models/Ticket.js')).Ticket;
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    
    const [tickets, mecanicos] = await Promise.all([
      Ticket.find().sort({ fecha_creacion: -1 }).limit(10),
      Mecanico.find()
    ]);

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

// API Routes
router.get('/', listarTickets);
router.post('/', crearTicket);
router.get('/sugerencia-inicial', obtenerSugerenciaInicial); // ✅ Esta ruta debe existir
router.get('/dashboard/data', obtenerDashboard);
router.post('/asignar', asignarTicket);
router.get('/:id', obtenerTicket);

export default router;