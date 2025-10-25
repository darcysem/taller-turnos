import mongoose from 'mongoose';

const mecanicoSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  especialidad: { type: String, required: true },
  estado: { 
    type: String, 
    enum: ['libre', 'ocupado', 'en_pausa', 'ausente'],
    default: 'libre'
  },
  carga_actual: { type: Number, default: 0 },
  telefono_contacto: { type: String },
  // Podemos agregar más campos después como:
  // especialidades: [String],
  // email: String,
  // horario_trabajo: { inicio: String, fin: String }
}, { timestamps: true });

// Métodos del mecánico
mecanicoSchema.methods.estaDisponible = function() {
  return this.estado === 'libre' && this.carga_actual < 3;
};

mecanicoSchema.methods.incrementarCarga = function() {
  this.carga_actual += 1;
  if (this.carga_actual > 0 && this.estado === 'libre') {
    this.estado = 'ocupado';
  }
  return this.save(); // ✅ Asegúrate de que retorne this.save()
};

mecanicoSchema.methods.decrementarCarga = function() {
  this.carga_actual = Math.max(0, this.carga_actual - 1);
  if (this.carga_actual === 0 && this.estado === 'ocupado') {
    this.estado = 'libre';
  }
  return this.save();
};

mecanicoSchema.methods.marcarEnPausa = function() {
  this.estado = 'en_pausa';
  return this.save();
};

mecanicoSchema.methods.reanudar = function() {
  if (this.carga_actual > 0) {
    this.estado = 'ocupado';
  } else {
    this.estado = 'libre';
  }
  return this.save();
};

export const Mecanico = mongoose.model('Mecanico', mecanicoSchema);