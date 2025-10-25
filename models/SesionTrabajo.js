import mongoose from 'mongoose';

const sesionSchema = new mongoose.Schema({
  ticket_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', required: true },
  mecanico_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Mecanico', required: true },
  inicio: { type: Date, default: Date.now },
  fin: { type: Date },
  estado: { 
    type: String, 
    enum: ['iniciada', 'en_pausa', 'finalizada'],
    default: 'iniciada'
  },
  tiempo_estimado_min: { type: Number, default: 25 },
  pausas: [{
    tipo: { 
      type: String, 
      enum: ['falta_repuesto', 'falta_herramienta', 'descanso', 'motivo_personal', 'falla_tecnica', 'otro'] 
    },
    motivo: String,
    inicio_pausa: Date,
    fin_pausa: Date,
    duracion_min: Number
  }]
}, { timestamps: true });

// Métodos de la sesión
sesionSchema.methods.iniciarPausa = function(tipo, motivo) {
  this.estado = 'en_pausa';
  this.pausas.push({
    tipo,
    motivo,
    inicio_pausa: new Date()
  });
  return this.save();
};

sesionSchema.methods.finalizarPausa = function() {
  if (this.estado === 'en_pausa' && this.pausas.length > 0) {
    const pausaActual = this.pausas[this.pausas.length - 1];
    pausaActual.fin_pausa = new Date();
    pausaActual.duracion_min = (pausaActual.fin_pausa - pausaActual.inicio_pausa) / (1000 * 60);
    
    this.estado = 'iniciada';
  }
  return this.save();
};

sesionSchema.methods.finalizarSesion = function() {
  this.estado = 'finalizada';
  this.fin = new Date();
  return this.save();
};

export const SesionTrabajo = mongoose.model('SesionTrabajo', sesionSchema);