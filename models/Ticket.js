import mongoose from "mongoose";

const ticketSchema = new mongoose.Schema(
  {
    // Informacion del cliente (guardamos copia para acceso rapido)
    cliente_id: { type: mongoose.Schema.Types.ObjectId, ref: "Cliente" },
    cliente_nombre: { type: String, required: true },
    cliente_cedula: { type: String, required: true },
    cliente_placa: { type: String, required: true },
    cliente_departamento_placa: { type: String, required: true },
    cliente_telefono: { type: String },

    // Informacion del servicio que necesita
    motivo_servicio: { type: String },
    observaciones: { type: String },

    // Donde esta el ticket en el proceso
    estado: {
      type: String,
   
      enum: [
        "creado",
        "en_cola",
        "asignado",
        "en_progreso",
        "pausado",
        "finalizado",
        "cancelado",
        "Programado", 
      ],

      default: "creado",
    },
    fecha_creacion: { type: Date, default: Date.now },
    fecha_asignacion: { type: Date }, // Se actualiza en marcarAsignado

    // Quien esta trabajando en este ticket
    mecanico_id: { type: mongoose.Schema.Types.ObjectId, ref: "Mecanico" },

    // Para tickets que son para despues
    es_reserva: { type: Boolean, default: false },
    fecha_reserva: { type: Date },


    // posicion_cola: { type: Number } // <-- ELIMINADO
  },
  { timestamps: true }
);

// Funciones que puede hacer un ticket


// Marcar que ya fue asignado a un mecanico
ticketSchema.methods.marcarAsignado = function (mecanicoId) {
  this.estado = "asignado";
  this.mecanico_id = mecanicoId;
  this.fecha_asignacion = new Date();
  return this;
};

// Marcar que el mecanico empezo a trabajar
ticketSchema.methods.marcarEnProgreso = function () {
  this.estado = "en_progreso";
  return this;
};

// Marcar que el trabajo ya termino
ticketSchema.methods.marcarFinalizado = function () {
  this.estado = "finalizado";
  return this;
};

// Calcular cuanto tiempo ha esperado el cliente
ticketSchema.methods.calcularTiempoEspera = function () {
  if (this.fecha_asignacion && this.fecha_creacion) {
    return (this.fecha_asignacion - this.fecha_creacion) / (1000 * 60); // minutos
  }
  return (new Date() - this.fecha_creacion) / (1000 * 60); // minutos
};

export const Ticket = mongoose.model("Ticket", ticketSchema);
