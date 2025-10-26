import mongoose from 'mongoose';

const clienteSchema = new mongoose.Schema({
  // Nombre completo del cliente
  nombre: { type: String, required: true },
  // Numero de identificacion unico
  cedula: { 
    type: String, 
    required: true, 
    unique: true,
    index: true 
  },
  // Numero de telefono de contacto
  telefono: { type: String, required: true },
  // Numero de placa del vehiculo
  placa: { type: String, required: true },
  // Departamento donde esta registrada la placa
  departamento_placa: { type: String, required: true }
}, { timestamps: true });

// Creamos un indice para buscar rapidamente por placa
clienteSchema.index({ placa: 1 });

// Funcion para buscar un cliente o crear uno nuevo si no existe
clienteSchema.statics.buscarOCrear = async function(datosCliente) {
  try {
    // Buscamos si ya existe un cliente con esta cedula
    let cliente = await this.findOne({ cedula: datosCliente.cedula });
    
    // Si no existe, creamos uno nuevo
    if (!cliente) {
      cliente = new this(datosCliente);
      await cliente.save();
    }
    
    return cliente;
  } catch (error) {
    // Si hay error por cedula duplicada, volvemos a buscar
    if (error.code === 11000) {
      return await this.findOne({ cedula: datosCliente.cedula });
    }
    throw error;
  }
};

export const Cliente = mongoose.model('Cliente', clienteSchema);