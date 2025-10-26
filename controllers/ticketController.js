import { Ticket } from '../models/Ticket.js';
import { Cliente } from '../models/Cliente.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';
import { Mecanico } from '../models/Mecanico.js';
import MotorSugerenciaService from '../Services/MotorSugerenciaService.js';
import ColaService from '../Services/ColaService.js';

// Funcion para crear una nueva sesion de trabajo
async function crearSesionTrabajo(ticketId, mecanicoId) {
  const sesion = new SesionTrabajo({
    ticket_id: ticketId,
    mecanico_id: mecanicoId,
    estado: 'iniciada'
  });
  await sesion.save();
  return sesion;
}

// Obtener sugerencia de mecanico al inicio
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

// Funcion principal para crear un nuevo ticket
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

    console.log('Datos recibidos - Tipo asignacion:', tipo_asignacion);

    // 1. Buscar cliente existente o crear uno nuevo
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

    // 2. Crear el ticket base primero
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

    // Crear el ticket primero para tener su ID
    const ticket = new Ticket(ticketData);
    await ticket.save();

    // 3. Decidir que hacer con el ticket segun el tipo de asignacion
    switch (tipo_asignacion) {
      case 'automatica':
        // El sistema elige el mejor mecanico disponible
        const sugerencia = await MotorSugerenciaService.sugerirMecanico();
        if (sugerencia.mecanico) {
          // Asignar el ticket al mecanico sugerido
          await ticket.marcarAsignado(sugerencia.mecanico._id);
          
          // Aumentar la carga de trabajo del mecanico
          const mecanico = await Mecanico.findById(sugerencia.mecanico._id);
          if (mecanico) {
            await mecanico.incrementarCarga();
          }
          
          // Crear sesion de trabajo
          const sesion = await crearSesionTrabajo(ticket._id, sugerencia.mecanico._id);
          asignacionResultado = { sesion };
          
          mensaje = `Ticket creado y asignado automaticamente a ${sugerencia.mecanico.nombre}`;
        } else {
          // Si no hay mecanicos, poner en cola de espera
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no hay mecanicos disponibles)';
        }
        break;

      case 'manual':
        // Asignar a un mecanico especifico elegido por el usuario
        if (mecanico_id) {
          await ticket.marcarAsignado(mecanico_id);
          
          const mecanico = await Mecanico.findById(mecanico_id);
          if (mecanico) {
            await mecanico.incrementarCarga();
            mensaje = `Ticket creado y asignado manualmente a ${mecanico.nombre}`;
            
            // Crear sesion de trabajo
            const sesion = await crearSesionTrabajo(ticket._id, mecanico_id);
            asignacionResultado = { sesion };
          }
        } else {
          // Si no se eligio mecanico, poner en cola
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no se selecciono mecanico)';
        }
        break;

      case 'reserva':
        // Crear una reserva para fecha futura
        if (fecha_reserva) {
          ticket.es_reserva = true;
          ticket.fecha_reserva = new Date(fecha_reserva);
          await ticket.save();
          mensaje = `Reserva creada para ${new Date(fecha_reserva).toLocaleString()}`;
        } else {
          // Si no hay fecha, poner en cola
          ticket.estado = 'en_cola';
          await ticket.save();
          await ColaService.agregarTicket(ticket._id);
          mensaje = 'Ticket creado y agregado a la cola (no se especifico fecha de reserva)';
        }
        break;

      default:
        // Por defecto, poner en cola de espera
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

// Obtener lista de tickets
export const listarTickets = async (req, res) => {
  try {
    const { estado, limit } = req.query;
    let filtro = {};
    
    // Filtrar por estado si se especifica
    if (estado) {
      filtro.estado = estado;
    }

    let query = Ticket.find(filtro)
      .populate('cliente_id')
      .populate('mecanico_id')
      .sort({ fecha_creacion: -1 });

    // Limitar cantidad si se especifica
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

// Obtener un ticket especifico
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

// Asignar un ticket a un mecanico manualmente
export const asignarTicket = async (req, res) => {
  try {
    const { ticketId, mecanicoId } = req.body;

    const ticket = await Ticket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Ticket no encontrado' });
    }

    // Marcar ticket como asignado al mecanico
    await ticket.marcarAsignado(mecanicoId);

    // Aumentar carga de trabajo del mecanico
    const mecanico = await Mecanico.findById(mecanicoId);
    if (mecanico) {
      await mecanico.incrementarCarga();
    }

    // Crear sesion de trabajo
    const sesion = await crearSesionTrabajo(ticketId, mecanicoId);

    // Quitar de la cola si estaba ahi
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

// Obtener datos para el dashboard del recepcionista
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