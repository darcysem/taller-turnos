import { Mecanico } from '../models/Mecanico.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';

// Mostrar lista de mecanicos en la pagina web
export const listarMecanicos = async (req, res) => {
  try {
    const mecanicos = await Mecanico.find();
    
    // Obtenemos informacion detallada de cada mecanico
    const mecanicosConDetalles = await Promise.all(
      mecanicos.map(async (mecanico) => {
        // Buscamos las sesiones de trabajo activas
        const sesionesActivas = await SesionTrabajo.find({
          mecanico_id: mecanico._id,
          estado: { $in: ['iniciada', 'en_pausa'] }
        }).populate('ticket_id');
        
        let tiempoRestante = 0;
        let sesionActiva = null;
        
        // Si tiene sesiones activas, calculamos cuanto tiempo falta
        if (sesionesActivas.length > 0) {
          sesionActiva = sesionesActivas[0];
          const tiempoTranscurrido = (new Date() - sesionActiva.inicio) / (1000 * 60);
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
    
    // Mostramos la pagina con los datos
    res.render('mecanicos', { 
      mecanicos: mecanicosConDetalles,
      titulo: 'Gestion de Mecanicos'
    });
    
  } catch (error) {
    console.error('Error al listar mecanicos:', error);
    res.status(500).render('error', { 
      error: 'Error al cargar la pagina de mecanicos',
      titulo: 'Error'
    });
  }
};

// Cambiar el estado de un mecanico
export const cambiarEstado = async (req, res) => {
  try {
    const { nombre, estado, comentario } = req.body;
    // Buscamos el mecanico por nombre y actualizamos su estado
    await Mecanico.findOneAndUpdate({ nombre }, { estado, comentario });
    // Volvemos a la pagina de mecanicos
    res.redirect('/mecanicos');
  } catch (error) {
    console.error('Error al cambiar estado:', error);
    res.status(500).render('error', { 
      error: 'Error al cambiar estado del mecanico',
      titulo: 'Error'
    });
  }
};