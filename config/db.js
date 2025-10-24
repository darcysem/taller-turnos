// config/db.js
import mongoose from "mongoose";

export const conectarDB = async () => {
  try {
    await mongoose.connect("mongodb://127.0.0.1:27017/taller_turnos", {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ Conectado a MongoDB");
  } catch (error) {
    console.error("❌ Error al conectar a MongoDB:", error);
    process.exit(1);
  }
};
