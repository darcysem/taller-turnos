import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({
  // Info del cliente (duplicada para rapidez, pero referenciamos Cliente también)
  cliente_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente' },
  cliente_nombre: { type: String, required: true },
  cliente_cedula: { type: String, required: true },
  cliente_placa: { type: String, required: true },
  cliente_departamento_placa: { type: String, required: true },
  cliente_telefono: { type: String },
  
  // Info del servicio
  motivo_servicio: { type: String },
  observaciones: { type: String },
  
  // Estados y fechas
  estado: { 
    type: String, 
    enum: ['creado', 'en_cola', 'asignado', 'en_progreso', 'pausado', 'finalizado', 'cancelado'],
    default: 'creado'
  },
  fecha_creacion: { type: Date, default: Date.now },
  fecha_asignacion: { Date },
  
  // Asignación
  mecanico_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Mecanico' },
  
  // Para reservas futuras
  es_reserva: { type: Boolean, default: false },
  fecha_reserva: { type: Date },
  
  // Para cola
  posicion_cola: { type: Number }
}, { timestamps: true });

// Métodos del ticket
ticketSchema.methods.marcarAsignado = function(mecanicoId) {
  this.estado = 'asignado';
  this.mecanico_id = mecanicoId;
  this.fecha_asignacion = new Date();
  return this.save();
};

ticketSchema.methods.marcarEnProgreso = function() {
  this.estado = 'en_progreso';
  return this.save();
};

ticketSchema.methods.marcarFinalizado = function() {
  this.estado = 'finalizado';
  return this.save();
};

ticketSchema.methods.calcularTiempoEspera = function() {
  if (this.fecha_asignacion && this.fecha_creacion) {
    return (this.fecha_asignacion - this.fecha_creacion) / (1000 * 60); // minutos
  }
  return (new Date() - this.fecha_creacion) / (1000 * 60); // minutos
};

export const Ticket = mongoose.model('Ticket', ticketSchema);