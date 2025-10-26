import { Ticket } from '../models/Ticket.js';

class ColaService {
  constructor() {
    this.cola = []; // Guardamos en memoria por ahora, luego podemos usar Redis
  }

  async agregarTicket(ticketId) {
    // Agregamos el ticket al final de la cola
    this.cola.push(ticketId);
    const posicion = this.cola.length;
    
    // Actualizamos la posicion en la base de datos
    await Ticket.findByIdAndUpdate(ticketId, { 
      posicion_cola: posicion,
      estado: 'en_cola'
    });
    
    return posicion;
  }

  async siguienteTicket() {
    // Si no hay tickets, devolvemos null
    if (this.cola.length === 0) return null;
    
    // Tomamos el primer ticket de la cola
    const ticketId = this.cola.shift();
    
    // Actualizamos las posiciones de los que quedan
    this.actualizarPosiciones();
    
    return ticketId;
  }

  async posicionEnCola(ticketId) {
    // Buscamos donde esta el ticket en la cola
    const index = this.cola.indexOf(ticketId);
    return index !== -1 ? index + 1 : null;
  }

  async longitudCola() {
    // Cuantos tickets hay en cola
    return this.cola.length;
  }

  actualizarPosiciones() {
    // Actualizamos la posicion de cada ticket en la base de datos
    this.cola.forEach(async (ticketId, index) => {
      await Ticket.findByIdAndUpdate(ticketId, { 
        posicion_cola: index + 1 
      });
    });
  }

  async procesarColaAutomaticamente() {
  try {
    // Si no hay tickets, no hacemos nada
    if (this.cola.length === 0) return;

    // Preguntamos que mecanico esta disponible
    const sugerencia = await MotorSugerenciaService.sugerirMecanico();
    if (!sugerencia.mecanico) return;

    // Tomamos el primer ticket de la cola
    const ticketId = this.cola[0];
    const ticket = await Ticket.findById(ticketId);
    
    // Si el ticket ya no esta en cola, lo quitamos
    if (!ticket || ticket.estado !== 'en_cola') {
      this.cola.shift();
      this.actualizarPosiciones();
      return;
    }

    // Asignamos el ticket al mecanico disponible
    await ticket.marcarAsignado(sugerencia.mecanico._id);
    
    // Aumentamos la carga de trabajo del mecanico
    const mecanico = await Mecanico.findById(sugerencia.mecanico._id);
    if (mecanico) {
      await mecanico.incrementarCarga();
    }

    // Creamos una nueva sesion de trabajo
    const sesion = new SesionTrabajo({
      ticket_id: ticketId,
      mecanico_id: sugerencia.mecanico._id,
      estado: 'iniciada'
    });
    await sesion.save();

    // Quitamos el ticket de la cola
    this.cola.shift();
    await this.actualizarPosiciones();

    console.log(`✅ Ticket ${ticketId} asignado automaticamente desde cola a ${sugerencia.mecanico.nombre}`);
    
  } catch (error) {
    console.error('Error en procesamiento automatico de cola:', error);
  }
}

  // Para cargar la cola desde la base de datos cuando inicia el servidor
  async inicializarDesdeBD() {
    const ticketsEnCola = await Ticket.find({ 
      estado: 'en_cola' 
    }).sort({ posicion_cola: 1 });
    
    this.cola = ticketsEnCola.map(ticket => ticket._id);
  }
}

// Exportamos una sola instancia del servicio
export default new ColaService();