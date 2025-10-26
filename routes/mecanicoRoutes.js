import express from 'express';
import { listarMecanicos, cambiarEstado } from '../controllers/mecanicoController.js';

const router = express.Router();

// Ruta para mostrar la pagina de mecanicos
router.get('/', listarMecanicos);

// Ruta para cambiar el estado de un mecanico
router.post('/estado', cambiarEstado);

// Ruta para obtener lista de mecanicos en formato JSON
router.get('/api', async (req, res) => {
  try {
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    const mecanicos = await Mecanico.find();
    res.json(mecanicos);
  } catch (error) {
    console.error('Error en API mecanicos:', error);
    res.status(500).json({ error: 'Error al obtener mecanicos' });
  }
});

// Ruta para obtener informacion detallada de los mecanicos
router.get('/api/detallados', async (req, res) => {
  try {
    const Mecanico = (await import('../models/Mecanico.js')).Mecanico;
    const SesionTrabajo = (await import('../models/SesionTrabajo.js')).SesionTrabajo;
    
    // Obtenemos todos los mecanicos
    const mecanicos = await Mecanico.find();
    
    // Para cada mecanico, buscamos su informacion detallada
    const mecanicosConDetalles = await Promise.all(
      mecanicos.map(async (mecanico) => {
        // Buscamos las sesiones de trabajo activas
        const sesionesActivas = await SesionTrabajo.find({
          mecanico_id: mecanico._id,
          estado: { $in: ['iniciada', 'en_pausa'] }
        }).populate('ticket_id');
        
        // Calculamos cuanto tiempo falta para terminar
        let tiempoRestante = 0;
        let sesionActiva = null;
        
        if (sesionesActivas.length > 0) {
          sesionActiva = sesionesActivas[0];
          // Calculamos cuanto tiempo ha pasado desde que empezo
          const tiempoTranscurrido = (new Date() - new Date(sesionActiva.inicio)) / (1000 * 60);
          // Calculamos cuanto tiempo falta
          tiempoRestante = Math.max(0, (sesionActiva.tiempo_estimado_min || 25) - tiempoTranscurrido);
        }
        
        // Devolvemos el mecanico con toda su informacion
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
    console.error('Error en API mecanicos detallados:', error);
    res.status(500).json({ error: 'Error al obtener mecanicos detallados' });
  }
});

export default router;