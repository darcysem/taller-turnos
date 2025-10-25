import mongoose from 'mongoose';

const clienteSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  cedula: { 
    type: String, 
    required: true, 
    unique: true,
    index: true 
  },
  telefono: { type: String, required: true },
  placa: { type: String, required: true },
  departamento_placa: { type: String, required: true }
}, { timestamps: true });

// Índice para búsquedas rápidas por placa
clienteSchema.index({ placa: 1 });

// Método estático para buscar o crear cliente
clienteSchema.statics.buscarOCrear = async function(datosCliente) {
  try {
    let cliente = await this.findOne({ cedula: datosCliente.cedula });
    
    if (!cliente) {
      cliente = new this(datosCliente);
      await cliente.save();
    }
    
    return cliente;
  } catch (error) {
    // Si hay error de duplicado, intentamos buscar nuevamente
    if (error.code === 11000) {
      return await this.findOne({ cedula: datosCliente.cedula });
    }
    throw error;
  }
};

export const Cliente = mongoose.model('Cliente', clienteSchema);