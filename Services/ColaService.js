import mongoose from 'mongoose';
import { Ticket } from '../models/Ticket.js';
// Necesitamos los modelos para la lógica de procesamiento automático
import { Mecanico } from '../models/Mecanico.js';
import { SesionTrabajo } from '../models/SesionTrabajo.js';
import MotorSugerenciaService from './MotorSugerenciaService.js';

class ColaService {
 
 // (Constructor "stateless" - Sin cambios desde Paso 6.2)
 constructor() {}

 /*
 * (Métodos obsoletos 'agregarTicket' y 'quitarTicketDeCola'
 * - Sin cambios desde Paso 6.2)
 */
 async agregarTicket(ticketId, session = null) {
  return true; 
 }
 async quitarTicketDeCola(ticketId, session = null) {
  return true;
 }

 /*
 * (Métodos de lectura 'siguienteTicket', 'posicionEnCola', 'longitudCola'
 * - Sin cambios desde Paso 6.2)
 */
 async siguienteTicket() {
  const ticket = await Ticket.findOne({ estado: 'en_cola' })
               .sort({ createdAt: 1 }); // FIFO
  return ticket;
 }

 async posicionEnCola(ticketId) {
  const ticket = await Ticket.findById(ticketId).select('createdAt estado');
  if (!ticket || ticket.estado !== 'en_cola') {
   return null;
  }
  const posicion = await Ticket.countDocuments({
   estado: 'en_cola',
   createdAt: { $lt: ticket.createdAt }
  });
  return posicion + 1;
 }

 async longitudCola() {
  return Ticket.countDocuments({ estado: 'en_cola' });
 }

 /*
 * Lógica de procesamiento automático de la cola
 * (Transaccional - Refactorizado en Paso 6.2)
 */
 async procesarColaAutomaticamente() {
  try {
      /*
       * =================================================================
       * ⬇️ INICIO DE CÓDIGO NUEVO (Paso 22.1 - Despertador de Reservas) ⬇️
       * =================================================================
       *
       * Explicación:
       * Antes de procesar la cola FIFO, "despertamos"
       * las reservas cuya hora ya ha llegado.
       */
      const ahora = new Date();

      // 1. Despertar Reservas GENERALES ("Cualquiera")
      // Estas se convierten en 'en_cola' para que el FIFO las tome.
      await Ticket.updateMany(
        {
          es_reserva: true,
          estado: 'creado',
          mecanico_id: null, // Sin mecánico específico
          fecha_reserva: { $lte: ahora } // Si la fecha ya pasó
        },
        { $set: { estado: 'en_cola' } }
      );

      // 2. Despertar Reservas ESPECÍFICAS (Con Mecánico)
      // (Esto es más complejo, lo hacemos 1 por 1)
      const reservasEspecificas = await Ticket.find({
        es_reserva: true,
        estado: 'creado',
        mecanico_id: { $ne: null }, // Con mecánico específico
        fecha_reserva: { $lte: ahora }
      });

      for (const ticket of reservasEspecificas) {
        try {
          // Usamos una mini-transacción para esta conversión
          const mecanico = await Mecanico.findById(ticket.mecanico_id);
          
          // Solo asignamos si el mecánico no está ausente
          if (mecanico && mecanico.estado !== 'ausente') {
            
            // Creamos la sesión (estado default es 'asignada')
            const sesion = new SesionTrabajo({
              ticket_id: ticket._id,
              mecanico_id: mecanico._id
            });
            
            // Actualizamos la carga del mecánico
            mecanico.incrementarCarga();
            
            // Cambiamos el estado del ticket
            ticket.estado = 'asignada'; 
            
            // Guardamos todo
            await sesion.save();
            await mecanico.save();
            await ticket.save(); // Guardar ticket al final
            
            console.log(`✅ Reserva ${ticket._id} despertada y asignada a ${mecanico.nombre}`);
          } else {
            // El mecánico está ausente. La reserva se va a la cola general.
            ticket.estado = 'en_cola';
            ticket.mecanico_id = null; // Quitamos la asignación
            await ticket.save();
          }
        } catch (e) {
          console.error(`Error al despertar reserva específica ${ticket._id}: ${e.message}`);
          // Si falla, se reintentará en el próximo ciclo de 10 seg
        }
      }
      /*
       * =================================================================
       * ⬆️ FIN DE CÓDIGO NUEVO ⬆️
       * =================================================================
       */


   // 1. ¿Hay tickets en cola? (Lógica FIFO existente)
   const longitud = await this.longitudCola();
   if (longitud === 0) {
    return; // No hay nada que procesar
   }

   /*
   * (Llamada al motor correcta - Sin cambios desde Paso 10.3)
   */
   // 2. ¿Hay mecánicos disponibles AHORA?
   const sugerencia = await MotorSugerenciaService.sugerirParaAsignacionInmediata();

   if (!sugerencia.mecanico) {
    return; // No hay mecánicos libres, no procesamos
   }
   
   const mecanicoId = sugerencia.mecanico._id;

   // 3. Iniciar la transacción
   const session = await mongoose.startSession();
   let ticketAsignado = null;

   try {
    // 4. Iniciar el "todo o nada"
    await session.withTransaction(async () => {
     
     // 5. Obtener y "bloquear" el siguiente ticket de la cola
     const ticket = await Ticket.findOneAndUpdate(
      { estado: 'en_cola' },
      { $set: { estado: 'asignado' } },
      { 
       new: true,
       sort: { createdAt: 1 }, // El más antiguo primero
       session: session
      }
     );

     if (!ticket) {
      return; 
     }
     
     ticketAsignado = ticket;

     // 6. Encontrar al mecánico (usando la sesión)
     const mecanico = await Mecanico.findById(mecanicoId).session(session);
     if (!mecanico) {
      throw new Error('Mecánico sugerido no encontrado.');
     }

     /*
     * =================================================================
     * ⬇️ INICIO DE CÓDIGO MODIFICADO (Paso 20 - Bug 'iniciada') ⬇️
     * =================================================================
     *
     * Explicación:
     * Eliminamos 'estado: "iniciada"'.
     * Ahora la sesión usará el default 'asignada' del modelo
     * (Paso 13.1), y el mecánico deberá iniciarla manualmente.
     */
     // 7. Aplicar la lógica de negocio (usando la sesión)
     ticket.marcarAsignado(mecanicoId); 
     mecanico.incrementarCarga();
     const sesionDeTrabajo = new SesionTrabajo({
      ticket_id: ticket._id,
      mecanico_id: mecanicoId,
      // estado: 'iniciada', // <-- ¡ELIMINADO! (Este era el Bug)
     });
     /*
     * =================================================================
     * ⬆️ FIN DE CÓDIGO MODIFICADO ⬆️
     * =================================================================
     */

     await sesionDeTrabajo.save({ session: session });
     await ticket.save({ session: session });
     await mecanico.save({ session: session });

    }); // Fin de withTransaction (COMMIT)

    if (ticketAsignado) {
     console.log(`✅ Ticket ${ticketAsignado._id} asignado automáticamente desde cola.`);
    }

   } catch (error) {
    console.error('Error en transacción de cola automática:', error.message);
  } finally {
    await session.endSession();
   }

  } catch (error) {
   console.error('Error en procesamiento automático de cola:', error);
  }
 } // Fin de procesarColaAutomaticamente
}

// Exportamos una sola instancia del servicio
export default new ColaService();

