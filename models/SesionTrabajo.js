import mongoose from 'mongoose';

const sesionSchema = new mongoose.Schema({
  // A que ticket pertenece esta sesion
  ticket_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true },
  // Que mecanico esta trabajando
  mecanico_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Mecanico', required: true },
  // Cuando empezo la sesion
  inicio: { type: Date, default: Date.now },
  // Cuando termino la sesion
  fin: { type: Date },
  // Estado actual de la sesion
  estado: { 
    type: String, 
    enum: ['iniciada', 'en_pausa', 'finalizada'],
    default: 'iniciada'
  },
  // Cuanto tiempo se estima que va a durar
  tiempo_estimado_min: { type: Number, default: 25 },
  // Lista de pausas durante el trabajo
  pausas: [{
    // Tipo de pausa
    tipo: { 
      type: String, 
      enum: ['falta_repuesto', 'falta_herramienta', 'descanso', 'motivo_personal', 'falla_tecnica', 'otro'] 
    },
    // Descripcion de la pausa
    motivo: String,
    // Cuando empezo la pausa
    inicio_pausa: Date,
    // Cuando termino la pausa
    fin_pausa: Date,
    // Cuanto duro la pausa en minutos
    duracion_min: Number
  }]
}, { timestamps: true });

// Funciones que puede hacer una sesion

// Poner la sesion en pausa
sesionSchema.methods.iniciarPausa = function(tipo, motivo) {
  this.estado = 'en_pausa';
  this.pausas.push({
    tipo,
    motivo,
    inicio_pausa: new Date()
  });
  return this.save();
};

// Quitar la pausa y volver a trabajar
sesionSchema.methods.finalizarPausa = function() {
  if (this.estado === 'en_pausa' && this.pausas.length > 0) {
    const pausaActual = this.pausas[this.pausas.length - 1];
    pausaActual.fin_pausa = new Date();
    pausaActual.duracion_min = (pausaActual.fin_pausa - pausaActual.inicio_pausa) / (1000 * 60);
    
    this.estado = 'iniciada';
  }
  return this.save();
};

// Terminar la sesion de trabajo
sesionSchema.methods.finalizarSesion = function() {
  this.estado = 'finalizada';
  this.fin = new Date();
  return this.save();
};

export const SesionTrabajo = mongoose.model('SesionTrabajo', sesionSchema);