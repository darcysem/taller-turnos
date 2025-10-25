import express from 'express';
import { listarMecanicos, cambiarEstado } from '../controllers/mecanicoController.js';

const router = express.Router();

// Ruta para la vista de mecánicos (HTML)
router.get('/', listarMecanicos);

// Ruta para cambiar estado (POST)
router.post('/estado', cambiarEstado);

// Ruta API para obtener mecánicos en JSON
router.get('/api', async (req, res) => {
  try {
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    const mecanicos = await Mecanico.find();
    res.json(mecanicos);
  } catch (error) {
    console.error('Error en API mecánicos:', error);
    res.status(500).json({ error: 'Error al obtener mecánicos' });
  }
});

// Ruta API para mecánicos con información detallada
router.get('/api/detallados', async (req, res) => {
  try {
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    const SesionTrabajo = (await import('../models/SesionTrabajo.js')).SesionTrabajo;
    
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

export default router;