import { Ticket } from '../models/Ticket.js';

class ColaService {
  constructor() {
    this.cola = []; // En memoria por ahora, podemos migrar a Redis después
  }

  async agregarTicket(ticketId) {
    this.cola.push(ticketId);
    const posicion = this.cola.length;
    
    // Actualizar la posición en la base de datos
    await Ticket.findByIdAndUpdate(ticketId, { 
      posicion_cola: posicion,
      estado: 'en_cola'
    });
    
    return posicion;
  }

  async siguienteTicket() {
    if (this.cola.length === 0) return null;
    
    const ticketId = this.cola.shift();
    
    // Actualizar posiciones de los tickets restantes
    this.actualizarPosiciones();
    
    return ticketId;
  }

  async posicionEnCola(ticketId) {
    const index = this.cola.indexOf(ticketId);
    return index !== -1 ? index + 1 : null;
  }

  async longitudCola() {
    return this.cola.length;
  }

  actualizarPosiciones() {
    this.cola.forEach(async (ticketId, index) => {
      await Ticket.findByIdAndUpdate(ticketId, { 
        posicion_cola: index + 1 
      });
    });
  }

  async procesarColaAutomaticamente() {
  try {
    // Si hay tickets en cola y mecánicos disponibles
    if (this.cola.length === 0) return;

    const sugerencia = await MotorSugerenciaService.sugerirMecanico();
    if (!sugerencia.mecanico) return;

    // Tomar el primer ticket de la cola (FIFO)
    const ticketId = this.cola[0];
    const ticket = await Ticket.findById(ticketId);
    
    if (!ticket || ticket.estado !== 'en_cola') {
      // Si el ticket ya no está en cola, quitarlo
      this.cola.shift();
      this.actualizarPosiciones();
      return;
    }

    // Asignar el ticket al mecánico disponible
    await ticket.marcarAsignado(sugerencia.mecanico._id);
    
    // Incrementar carga del mecánico
    const mecanico = await Mecanico.findById(sugerencia.mecanico._id);
    if (mecanico) {
      await mecanico.incrementarCarga();
    }

    // Crear sesión de trabajo
    const sesion = new SesionTrabajo({
      ticket_id: ticketId,
      mecanico_id: sugerencia.mecanico._id,
      estado: 'iniciada'
    });
    await sesion.save();

    // Remover de la cola
    this.cola.shift();
    await this.actualizarPosiciones();

    console.log(`✅ Ticket ${ticketId} asignado automáticamente desde cola a ${sugerencia.mecanico.nombre}`);
    
  } catch (error) {
    console.error('Error en procesamiento automático de cola:', error);
  }
}

  // Para reiniciar la cola desde la base de datos al iniciar el servidor
  async inicializarDesdeBD() {
    const ticketsEnCola = await Ticket.find({ 
      estado: 'en_cola' 
    }).sort({ posicion_cola: 1 });
    
    this.cola = ticketsEnCola.map(ticket => ticket._id);
  }
}



export default new ColaService();