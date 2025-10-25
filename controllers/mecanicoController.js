import { Mecanico } from '../models/Mecanico.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';

// Listar mecánicos para la vista HTML
export const listarMecanicos = async (req, res) => {
  try {
    const mecanicos = await Mecanico.find();
    
    // Obtener información detallada para la vista
    const mecanicosConDetalles = await Promise.all(
      mecanicos.map(async (mecanico) => {
        const sesionesActivas = await SesionTrabajo.find({
          mecanico_id: mecanico._id,
          estado: { $in: ['iniciada', 'en_pausa'] }
        }).populate('ticket_id');
        
        let tiempoRestante = 0;
        let sesionActiva = null;
        
        if (sesionesActivas.length > 0) {
          sesionActiva = sesionesActivas[0];
          const tiempoTranscurrido = (new Date() - sesionActiva.inicio) / (1000 * 60);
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
    
    res.render('mecanicos', { 
      mecanicos: mecanicosConDetalles,
      titulo: 'Gestión de Mecánicos'
    });
    
  } catch (error) {
    console.error('Error al listar mecánicos:', error);
    res.status(500).render('error', { 
      error: 'Error al cargar la página de mecánicos',
      titulo: 'Error'
    });
  }
};

// Cambiar estado de mecánico
export const cambiarEstado = async (req, res) => {
  try {
    const { nombre, estado, comentario } = req.body;
    await Mecanico.findOneAndUpdate({ nombre }, { estado, comentario });
    res.redirect('/mecanicos');
  } catch (error) {
    console.error('Error al cambiar estado:', error);
    res.status(500).render('error', { 
      error: 'Error al cambiar estado del mecánico',
      titulo: 'Error'
    });
  }
};