import mongoose from 'mongoose';

const mecanicoSchema = new mongoose.Schema({
  // Nombre del mecanico
  nombre: { type: String, required: true },
  // Que tipo de trabajo hace
  especialidad: { type: String, required: true },
  // Estado actual del mecanico
  estado: { 
    type: String, 
    enum: ['libre', 'ocupado', 'en_pausa', 'ausente'],
    default: 'libre'
  },
  // Cuantos trabajos tiene asignados
  carga_actual: { type: Number, default: 0 },
  // Numero de telefono
  telefono_contacto: { type: String },
  // Podemos agregar mas informacion despues como:
  // especialidades: [String],
  // email: String,
  // horario_trabajo: { inicio: String, fin: String }
}, { timestamps: true });

// Funciones que puede hacer un mecanico

// Ver si puede tomar mas trabajo
mecanicoSchema.methods.estaDisponible = function() {
  return this.estado === 'libre' && this.carga_actual < 3;
};

// Aumentar la cantidad de trabajo que tiene
mecanicoSchema.methods.incrementarCarga = function() {
  this.carga_actual += 1;
  // Si tenia estado libre y ahora tiene trabajo, cambia a ocupado
  if (this.carga_actual > 0 && this.estado === 'libre') {
    this.estado = 'ocupado';
  }
  return this.save();
};

// Disminuir la cantidad de trabajo que tiene
mecanicoSchema.methods.decrementarCarga = function() {
  this.carga_actual = Math.max(0, this.carga_actual - 1);
  // Si se quedo sin trabajo, cambia a libre
  if (this.carga_actual === 0 && this.estado === 'ocupado') {
    this.estado = 'libre';
  }
  return this.save();
};

// Poner al mecanico en pausa
mecanicoSchema.methods.marcarEnPausa = function() {
  this.estado = 'en_pausa';
  return this.save();
};

// Quitar la pausa del mecanico
mecanicoSchema.methods.reanudar = function() {
  // Si tiene trabajo, vuelve a ocupado
  if (this.carga_actual > 0) {
    this.estado = 'ocupado';
  } else {
    // Si no tiene trabajo, vuelve a libre
    this.estado = 'libre';
  }
  return this.save();
};

export const Mecanico = mongoose.model('Mecanico', mecanicoSchema);