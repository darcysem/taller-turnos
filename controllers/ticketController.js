import { Ticket } from '../models/Ticket.js';
import { Cliente } from '../models/Cliente.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';
import { Mecanico } from '../models/Mecanico.js';
import MotorSugerenciaService from '../Services/MotorSugerenciaService.js';
import ColaService from '../Services/ColaService.js';

// Función auxiliar para crear sesión de trabajo
async function crearSesionTrabajo(ticketId, mecanicoId) {
  const sesion = new SesionTrabajo({
    ticket_id: ticketId,
    mecanico_id: mecanicoId,
    estado: 'iniciada'
  });
  await sesion.save();
  return sesion;
}

// Obtener sugerencia inicial
export const obtenerSugerenciaInicial = async (req, res) => {
  try {
    const sugerencia = await MotorSugerenciaService.sugerirMecanico();
    res.json({
      success: true,
      sugerencia
    });
  } catch (error) {
    console.error('Error al obtener sugerencia inicial:', error);
    res.status(500).json({ success: false, error: 'Error al obtener sugerencia' });
  }
};

// Función principal para crear ticket - COMPLETAMENTE CORREGIDA
export const crearTicket = async (req, res) => {
  try {
    const { 
      cliente_nombre, 
      cliente_cedula, 
      cliente_placa, 
      cliente_departamento_placa, 
      cliente_telefono, 
      motivo_servicio, 
      observaciones,
      tipo_asignacion,
      mecanico_id,
      fecha_reserva
    } = req.body;

    console.log('Datos recibidos - Tipo asignación:', tipo_asignacion);

    // 1. Crear o buscar cliente
    let cliente;
    try {
      cliente = await Cliente.buscarOCrear({
        nombre: cliente_nombre,
        cedula: cliente_cedula,
        telefono: cliente_telefono,
        placa: cliente_placa,
        departamento_placa: cliente_departamento_placa
      });
    } catch (error) {
      console.error('Error con cliente:', error);
      cliente = null;
    }

    // 2. Crear ticket base PRIMERO (esto es clave)
    const ticketData = {
      cliente_id: cliente ? cliente._id : null,
      cliente_nombre,
      cliente_cedula,
      cliente_placa,
      cliente_departamento_placa,
      cliente_telefono,
      motivo_servicio,
      observaciones,
      estado: 'creado'
    };

    let mensaje = 'Ticket creado';
    let asignacionResultado = null;

    // CREAR EL TICKET PRIMERO para tener el ID disponible
    const ticket = new Ticket(ticketData);
    await ticket.save();

    // 3. Procesar según el tipo de asignación (AHORA con ticket._id disponible)
    switch (tipo_asignacion) {
      case 'automatica':
        // Asignación automática al mejor mecánico disponible
        const sugerencia = await MotorSugerenciaService.sugerirMecanico();
        if (sugerencia.mecanico) {
          // Actualizar ticket con la asignación
          await ticket.marcarAsignado(sugerencia.mecanico._id);
          
          // Incrementar carga del mecánico
          const mecanico = await Mecanico.findById(sugerencia.mecanico._id);
          if (mecanico) {
            await mecanico.incrementarCarga();
          }
          
          // Crear sesión de trabajo CON el ticket_id ya disponible
          const sesion = await crearSesionTrabajo(ticket._id, sugerencia.mecanico._id);
          asignacionResultado = { sesion };
          
          mensaje = `Ticket creado y asignado automáticamente a ${sugerencia.mecanico.nombre}`;
        } else {
          // Si no hay mecánicos disponibles, poner en cola
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no hay mecánicos disponibles)';
        }
        break;

      case 'manual':
        // Asignación manual a mecánico específico
        if (mecanico_id) {
          await ticket.marcarAsignado(mecanico_id);
          
          const mecanico = await Mecanico.findById(mecanico_id);
          if (mecanico) {
            await mecanico.incrementarCarga();
            mensaje = `Ticket creado y asignado manualmente a ${mecanico.nombre}`;
            
            // Crear sesión de trabajo
            const sesion = await crearSesionTrabajo(ticket._id, mecanico_id);
            asignacionResultado = { sesion };
          }
        } else {
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no se seleccionó mecánico)';
        }
        break;

      case 'reserva':
        // Reserva para fecha futura
        if (fecha_reserva) {
          ticket.es_reserva = true;
          ticket.fecha_reserva = new Date(fecha_reserva);
          await ticket.save();
          mensaje = `Reserva creada para ${new Date(fecha_reserva).toLocaleString()}`;
        } else {
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no se especificó fecha de reserva)';
        }
        break;

      default:
        // Por defecto, poner en cola
        ticket.estado = 'en_cola';
        await ticket.save();
        await ColaService.agregarTicket(ticket._id);
        mensaje = 'Ticket creado y agregado a la cola';
        break;
    }

    res.json({
      success: true,
      ticket,
      asignacionResultado,
      mensaje
    });

  } catch (error) {
    console.error('Error completo al crear ticket:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
};

// Listar tickets
export const listarTickets = async (req, res) => {
  try {
    const { estado, limit } = req.query;
    let filtro = {};
    
    if (estado) {
      filtro.estado = estado;
    }

    let query = Ticket.find(filtro)
      .populate('cliente_id')
      .populate('mecanico_id')
      .sort({ fecha_creacion: -1 });

    if (limit) {
      query = query.limit(parseInt(limit));
    }

    const tickets = await query;

    res.json({ success: true, tickets });
  } catch (error) {
    console.error('Error al listar tickets:', error);
    res.status(500).json({ success: false, error: 'Error al listar tickets' });
  }
};

// Obtener ticket específico
export const obtenerTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await Ticket.findById(id)
      .populate('cliente_id')
      .populate('mecanico_id');

    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Ticket no encontrado' });
    }

    res.json({ success: true, ticket });
  } catch (error) {
    console.error('Error al obtener ticket:', error);
    res.status(500).json({ success: false, error: 'Error al obtener ticket' });
  }
};

// Asignar ticket manualmente
export const asignarTicket = async (req, res) => {
  try {
    const { ticketId, mecanicoId } = req.body;

    const ticket = await Ticket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Ticket no encontrado' });
    }

    // Marcar ticket como asignado
    await ticket.marcarAsignado(mecanicoId);

    // Incrementar carga del mecánico
    const mecanico = await Mecanico.findById(mecanicoId);
    if (mecanico) {
      await mecanico.incrementarCarga();
    }

    // Crear sesión de trabajo
    const sesion = await crearSesionTrabajo(ticketId, mecanicoId);

    // Remover de la cola si estaba en ella
    const posicion = await ColaService.posicionEnCola(ticketId);
    if (posicion) {
      const index = ColaService.cola.indexOf(ticketId);
      if (index !== -1) {
        ColaService.cola.splice(index, 1);
        await ColaService.actualizarPosiciones();
      }
    }

    res.json({
      success: true,
      ticket,
      sesion,
      mensaje: 'Ticket asignado exitosamente'
    });

  } catch (error) {
    console.error('Error al asignar ticket:', error);
    res.status(500).json({ success: false, error: 'Error al asignar ticket' });
  }
};

// Dashboard del recepcionista
export const obtenerDashboard = async (req, res) => {
  try {
    const [ticketsEnCola, mecanicos, sugerencia] = await Promise.all([
      Ticket.find({ estado: 'en_cola' }).sort({ posicion_cola: 1 }),
      Mecanico.find(),
      MotorSugerenciaService.sugerirMecanico()
    ]);

    res.json({
      success: true,
      datos: {
        ticketsEnCola: ticketsEnCola.length,
        mecanicos,
        sugerenciaMecanico: sugerencia,
        cola: ticketsEnCola
      }
    });
  } catch (error) {
    console.error('Error en dashboard:', error);
    res.status(500).json({ success: false, error: 'Error al obtener dashboard' });
  }
};