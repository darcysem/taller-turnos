import mongoose from "mongoose";
import { Ticket } from "../models/Ticket.js";
import { Cliente } from "../models/Cliente.js";
import { SesionTrabajo } from "../models/SesionTrabajo.js";
import { Mecanico } from "../models/Mecanico.js";
import MotorSugerenciaService from "../Services/MotorSugerenciaService.js";
import ColaService from "../Services/ColaService.js";
//Importamos el bot
import BotService from "../Bot-Telegram/botService.js";



async function _realizarAsignacion(
  ticket,
  mecanicoId,
  session,
  crearSesion = true
) {
  const mecanico = await Mecanico.findById(mecanicoId).session(session);
  if (!mecanico) {
    throw new Error("Mecánico no encontrado.");
  }

  // (Bug Manual Asignación) Chequeamos si está ausente
  if (mecanico.estado === "ausente") {
    throw new Error(
      `El mecánico ${mecanico.nombre} está 'ausente' y no puede recibir tickets.`
    );
  }

  ticket.marcarAsignado(mecanicoId);
  mecanico.incrementarCarga(); // Aumenta la carga (ej. de 2 a 3)

  let sesionDeTrabajo = null;
  if (crearSesion) {
    sesionDeTrabajo = new SesionTrabajo({
      ticket_id: ticket._id,
      mecanico_id: mecanicoId,
      // estado: "iniciada", // <-- ELIMINADO. (Default ahora es 'asignada')
    });
    await sesionDeTrabajo.save({ session: session });
  }

  await ticket.save({ session: session });
  await mecanico.save({ session: session });

  await ColaService.quitarTicketDeCola(ticket._id);

  if (sesionDeTrabajo){
    BotService.notificarAsignacion(mecanico._id, sesionDeTrabajo, ticket);
  }

  return { mecanico, sesionDeTrabajo };
}


// (Sin cambios - Paso 10.2)
export const obtenerSugerenciaInicial = async (req, res) => {
  try {
    const sugerencia = await MotorSugerenciaService.sugerirProximoDisponible();
    res.json({
      success: true,
      sugerencia,
    });
  } catch (error) {
    console.error("Error al obtener sugerencia inicial:", error);
    res
      .status(500)
      .json({ success: false, error: "Error al obtener sugerencia" });
  }
};

// Funcion principal para crear un nuevo ticket
export const crearTicket = async (req, res) => {
  const session = await mongoose.startSession();
  let ticketCreado = null;
  let asignacionResultado = null;
  let mensaje = "Ticket creado";

  try {
    await session.withTransaction(async () => {
      const {
        cliente_nombre,
        cliente_cedula,
        cliente_placa,
        cliente_departamento_placa,
        cliente_telefono,
        motivo_servicio,
        observaciones,
        tipo_asignacion,
        mecanico_id, // <-- Este ID ya viene consolidado desde el frontend
        fecha_reserva,
      } = req.body;

      const cliente = await Cliente.buscarOCrear(
        {
          nombre: cliente_nombre,
          cedula: cliente_cedula,
          telefono: cliente_telefono,
          placa: cliente_placa,
          departamento_placa: cliente_departamento_placa,
        },
        session
      );

      const ticketData = {
        cliente_id: cliente._id,
        cliente_nombre,
        cliente_cedula,
        cliente_placa,
        cliente_departamento_placa,
        cliente_telefono,
        motivo_servicio,
        observaciones,
        estado: "creado",
      };

      const ticket = new Ticket(ticketData);
      await ticket.save({ session: session });
      ticketCreado = ticket;

      
      switch (tipo_asignacion) {
        case "automatica_sugerida": // <-- Opción 1 
          const sugerencia =
            await MotorSugerenciaService.sugerirProximoDisponible();

          if (sugerencia.mecanico) {
            const { mecanico, sesionDeTrabajo } = await _realizarAsignacion(
              ticket,
              sugerencia.mecanico._id,
              session
            );
            asignacionResultado = { sesion: sesionDeTrabajo };
            mensaje = `Ticket asignado a ${mecanico.nombre} (se agregó a su cola)`;
          } else {
            ticket.estado = "en_cola";
            await ticket.save({ session: session });
            await ColaService.agregarTicket(ticket._id);
            mensaje =
              "Ticket creado y agregado a la cola general (sin mecánicos)";
          }
          break;

        case "cola_general": // <-- Opción 2 (
          ticket.estado = "en_cola";
          await ticket.save({ session: session });
          await ColaService.agregarTicket(ticket._id);
          mensaje = "Ticket creado y agregado a la cola general (FIFO)";
          break;

        case "manual": // <-- Opción 3 
          if (mecanico_id) {
            const { mecanico, sesionDeTrabajo } = await _realizarAsignacion(
              ticket,
              mecanico_id,
              session
            );
            asignacionResultado = { sesion: sesionDeTrabajo };
            mensaje = `Ticket asignado manualmente a ${mecanico.nombre}`;
          } else {
            // Fallback si no seleccionan mecánico
            ticket.estado = "en_cola";
            await ticket.save({ session: session });
            await ColaService.agregarTicket(ticket._id);
            mensaje = "Ticket creado y agregado a la cola general";
          }
          break;

        case "reserva": // <-- Opción 4 
          if (fecha_reserva) {
            const fechaSeleccionada = new Date(fecha_reserva);
            const hoy = new Date();
            // Reseteamos horas para comparar solo fechas
            hoy.setHours(0, 0, 0, 0);
            fechaSeleccionada.setHours(0, 0, 0, 0);

            // Comparamos si la fecha es estrictamente futura
            if (fechaSeleccionada > hoy) {
              // Es una reserva futura
              ticket.es_reserva = true;
              ticket.fecha_reserva = fechaSeleccionada;
              ticket.estado = "Programado"; // <-- nuevo estado para el turno agendado..

              //  Guardamos el mecánico
              if (mecanico_id) {
                ticket.mecanico_id = mecanico_id;
                mensaje = `Reserva programada para ${ticket.fecha_reserva.toLocaleDateString()} con mecánico.`;
              } else {
                mensaje = `Reserva programada para ${ticket.fecha_reserva.toLocaleDateString()} (Cola General).`;
              }

              await ticket.save({ session: session });
              // ¡NO se agrega a ColaService!
            } else {
              // La fecha es HOY, se trata como "Cola General"
              ticket.estado = "en_cola";
              await ticket.save({ session: session });
              await ColaService.agregarTicket(ticket._id);
              mensaje =
                "La fecha es hoy. El ticket se agregó a la cola general (FIFO)";
            }
          } else {
            // Fallback (reserva sin fecha)
            ticket.estado = "en_cola";
            await ticket.save({ session: session });
            await ColaService.agregarTicket(ticket._id);
            mensaje = "Ticket creado en cola (reserva sin fecha)";
          }
          break;

        default: // (Fallback por si 'tipo_asignacion' es nulo)
          ticket.estado = "en_cola";
          await ticket.save({ session: session });
          await ColaService.agregarTicket(ticket._id);
          mensaje = "Ticket creado y agregado a la cola general";
          break;
      }
     
    });

    res.json({
      success: true,
      ticket: ticketCreado,
      asignacionResultado,
      mensaje,
    });
  } catch (error) {
    console.error("Error transaccional al crear ticket:", error);
    s;
    res.status(500).json({
      success: false,
      error: `Error en transacción: ${error.message}`,
    });
  } finally {
    await session.endSession();
  }
};


export const listarTickets = async (req, res) => {
  try {
    const { estado, limit } = req.query;
    let filtro = {};

    if (estado) {
      filtro.estado = estado;
    }

    let query = Ticket.find(filtro)
      .populate("cliente_id")
      .populate("mecanico_id")
      .sort({ createdAt: 1 }); // Orden FIFO

    if (limit) {
      query = query.limit(parseInt(limit));
    }

    const tickets = await query;
    res.json({ success: true, tickets });
  } catch (error) {
    console.error("Error al listar tickets:", error);
    res.status(500).json({ success: false, error: "Error al listar tickets" });
  }
};


export const obtenerTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await Ticket.findById(id)
      .populate("cliente_id")
      .populate("mecanico_id");

    if (!ticket) {
      return res
        .status(404)
        .json({ success: false, error: "Ticket no encontrado" });
    }

    res.json({ success: true, ticket });
  } catch (error) {
    console.error("Error al obtener ticket:", error);
    res.status(500).json({ success: false, error: "Error al obtener ticket" });
  }
};


export const asignarTicket = async (req, res) => {
  const session = await mongoose.startSession();
  let ticketActualizado = null;
  let asignacionResultado = null;

  try {
    await session.withTransaction(async () => {
      const { ticketId, mecanicoId } = req.body;

      const ticket = await Ticket.findById(ticketId).session(session);
      if (!ticket) {
        throw new Error("Ticket no encontrado");
      }

      const { mecanico, sesionDeTrabajo } = await _realizarAsignacion(
        ticket,
        mecanicoId,
        session
      );

      ticketActualizado = ticket;
      asignacionResultado = { sesion: sesionDeTrabajo };
    });

    res.json({
      success: true,
      ticket: ticketActualizado,
      sesion: asignacionResultado.sesion,
      mensaje: "Ticket asignado exitosamente",
    });
  } catch (error) {
    console.error("Error al asignar ticket:", error);
    res.status(500).json({
      success: false,
      error: `Error en transacción: ${error.message}`,
    });
  } finally {
    await session.endSession();
  }
};


export const obtenerDashboard = async (req, res) => {
  try {
    const [ticketsEnCola, mecanicos, sugerencia] = await Promise.all([
      Ticket.find({ estado: "en_cola" }).sort({ createdAt: 1 }),
      Mecanico.find(),
      MotorSugerenciaService.sugerirProximoDisponible(),
    ]);

    res.json({
      success: true,
      datos: {
        ticketsEnCola: ticketsEnCola.length,
        mecanicos,
        sugerenciaMecanico: sugerencia,
        cola: ticketsEnCola,
      },
    });
  } catch (error) {
    console.error("Error en dashboard:", error);
    res
      .status(500)
      .json({ success: false, error: "Error al obtener dashboard" });
  }
};
