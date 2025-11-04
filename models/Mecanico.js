import mongoose from "mongoose";

const mecanicoSchema = new mongoose.Schema(
  {
    // Nombre del mecanico
    nombre: { type: String, required: true },
    // Que tipo de trabajo hace
    especialidad: { type: String, required: true },
    // Estado actual del mecanico
    estado: {
      type: String,
      enum: ["libre", "ocupado", "en_pausa", "ausente"],
      default: "libre",
    },
    // Cuantos trabajos tiene asignados AHORA (Carga Instantánea)
    carga_actual: { type: Number, default: 0 },
    // Numero de telefono
    telefono_contacto: { type: String },

    

    // Cuántos tickets ha completado en el periodo (Equidad)
    carga_historica_periodo: {
      type: Number,
      default: 0,
      index: true, // Lo usaremos para ordenar/sugerir
    },
    // Cuándo fue la última vez que reiniciamos este contador (ej. 1ro del mes)
    fecha_reinicio_carga: {
      type: Date,
      default: Date.now,
    },
    
  },
  { timestamps: true }
);

// --- Métodos (Modificados para Transacciones en Paso 5.1) ---

// Ver si puede tomar mas trabajo
mecanicoSchema.methods.estaDisponible = function () {
  return this.estado === "libre" && this.carga_actual < 3;
};

// Aumentar la cantidad de trabajo que tiene
mecanicoSchema.methods.incrementarCarga = function () {
  this.carga_actual += 1;
  if (this.carga_actual > 0 && this.estado === "libre") {
    this.estado = "ocupado";
  }
  return this; // No guarda (para transacciones)
};

// Disminuir la cantidad de trabajo que tiene
mecanicoSchema.methods.decrementarCarga = function () {
  this.carga_actual = Math.max(0, this.carga_actual - 1);
  if (this.carga_actual === 0 && this.estado === "ocupado") {
    this.estado = "libre";
  }
  return this; // No guarda (para transacciones)
};

// Poner al mecanico en pausa
mecanicoSchema.methods.marcarEnPausa = function () {
  this.estado = "en_pausa";
  return this; // No guarda (para transacciones)
};

// Quitar la pausa del mecanico
mecanicoSchema.methods.reanudar = function () {
  if (this.carga_actual > 0) {
    this.estado = "ocupado";
  } else {
    this.estado = "libre";
  }
  return this; // No guarda (para transacciones)
};

export const Mecanico = mongoose.model("Mecanico", mecanicoSchema);
