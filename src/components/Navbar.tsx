// src/components/Navbar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { descargarArchivoAuditoria } from "@/lib/auditLogger";

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [rol, setRol] = useState<string>("hincha");
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [gestionAbierta, setGestionAbierta] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const docRef = doc(db, "users", currentUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setRol(docSnap.data().rol || "hincha");
          }
        } catch (e) {
          console.error("Error al obtener rol:", e);
        }
      } else {
        setRol("hincha");
      }
    });
    return () => unsubscribe();
  }, []);

  // Cierra el dropdown de Gestión al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setGestionAbierta(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const esAdminGeneral = rol === "admingeneral" || rol === "admin";
  const esAdminAsociacion = rol === "adminasociacion";
  const esDelegado = rol === "delegado";
  const esArbitro = rol === "arbitro";
  const esTurno = rol === "turno";
  const esMultimedia = rol === "multimedia";

  const tieneGestion =
    esDelegado ||
    esTurno ||
    esArbitro ||
    esMultimedia ||
    esAdminAsociacion ||
    esAdminGeneral;

  const cerrarTodo = () => {
    setMenuAbierto(false);
    setGestionAbierta(false);
  };

  return (
    <header className="bg-slate-900 border-b-2 border-slate-800 text-white sticky top-0 z-50 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex justify-between items-center gap-4">
        {/* Marca y Badge de Perfil (protegidos contra encogimiento) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/"
            onClick={cerrarTodo}
            className="font-black text-lg sm:text-xl tracking-wider text-blue-400 whitespace-nowrap"
          >
            FUTBIAN.PRO
          </Link>
          <span className="bg-slate-950 text-sky-300 border border-slate-700 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0">
            {rol}
          </span>
        </div>

        {/* Acciones Rápidas Móvil + Botón Hamburguesa */}
        <div className="flex items-center gap-2 xl:hidden shrink-0">
          <Link
            href="/en-vivo"
            onClick={cerrarTodo}
            className="bg-red-600 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase border border-white whitespace-nowrap"
          >
            🔴 Vivo
          </Link>
          <button
            type="button"
            onClick={() => setMenuAbierto(!menuAbierto)}
            className="bg-slate-950 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg border-2 border-slate-700 text-xs font-black uppercase whitespace-nowrap"
          >
            {menuAbierto ? "✕ Cerrar" : "☰ Menú"}
          </button>
        </div>

        {/* Navegación Desktop en 1 sola fila */}
        <nav className="hidden xl:flex items-center gap-1.5 text-xs font-bold">
          <Link
            href="/"
            className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap ${
              pathname === "/" ? "bg-blue-600 text-white" : "hover:text-blue-300"
            }`}
          >
            Inicio
          </Link>
          <Link
            href="/tablas"
            className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap ${
              pathname === "/tablas"
                ? "bg-blue-600 text-white"
                : "hover:text-blue-300"
            }`}
          >
            Posiciones
          </Link>
          <Link
            href="/goleadores"
            className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap ${
              pathname === "/goleadores"
                ? "bg-blue-600 text-white"
                : "hover:text-blue-300"
            }`}
          >
            Goleadores
          </Link>
          <Link
            href="/fixture"
            className={`px-2.5 py-1.5 rounded-lg transition whitespace-nowrap ${
              pathname === "/fixture"
                ? "bg-blue-600 text-white"
                : "hover:text-blue-300"
            }`}
          >
            Fixture
          </Link>

          <Link
            href="/hazte-fan"
            className="bg-yellow-400 text-black px-3 py-1.5 rounded-lg font-black uppercase hover:bg-yellow-300 border border-yellow-200 transition whitespace-nowrap"
          >
            ⭐ Hazte Fan
          </Link>

          <Link
            href="/manual"
            className={`px-3 py-1.5 rounded-lg font-black uppercase text-xs border transition whitespace-nowrap ${
              pathname === "/manual"
                ? "bg-cyan-500 text-black border-white"
                : "bg-slate-950 text-cyan-300 border-cyan-500/50 hover:bg-cyan-500 hover:text-black"
            }`}
          >
            📖 Manual
          </Link>

          <Link
            href="/en-vivo"
            className="bg-red-600/20 text-red-400 border border-red-500/60 px-3 py-1.5 rounded-lg hover:bg-red-600 hover:text-white transition whitespace-nowrap"
          >
            🔴 En Vivo
          </Link>

          {/* Menú Desplegable de Gestión (solo roles autorizados) */}
          {tieneGestion && (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setGestionAbierta(!gestionAbierta)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-black uppercase text-xs border transition whitespace-nowrap ${
                  gestionAbierta
                    ? "bg-emerald-500 text-slate-950 border-emerald-300"
                    : "bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25"
                }`}
              >
                ⚙️ Gestión
                <span className="text-[10px]">{gestionAbierta ? "▲" : "▼"}</span>
              </button>

              {gestionAbierta && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-2 z-50">
                  {(esDelegado ||
                    esTurno ||
                    esArbitro ||
                    esMultimedia ||
                    esAdminAsociacion ||
                    esAdminGeneral) && (
                    <>
                      <p className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Operación y Cancha
                      </p>
                      {(esDelegado || esAdminAsociacion || esAdminGeneral) && (
                        <Link
                          href="/dashboard/mi-club"
                          onClick={cerrarTodo}
                          className="block px-3.5 py-2 text-xs font-bold text-yellow-400 hover:bg-slate-800 transition"
                        >
                          🛡️ Mi Club
                        </Link>
                      )}
                      {(esTurno ||
                        esArbitro ||
                        esAdminAsociacion ||
                        esAdminGeneral) && (
                        <>
                          <Link
                            href="/dashboard/planilla"
                            onClick={cerrarTodo}
                            className="block px-3.5 py-2 text-xs font-bold text-yellow-400 hover:bg-slate-800 transition"
                          >
                            ⏱ Planilla Arbitral
                          </Link>
                          <Link
                            href="/dashboard/liguilla"
                            onClick={cerrarTodo}
                            className="block px-3.5 py-2 text-xs font-bold text-yellow-400 hover:bg-slate-800 transition"
                          >
                            🏆 Liguilla
                          </Link>
                        </>
                      )}
                      {(esMultimedia ||
                        esAdminAsociacion ||
                        esAdminGeneral) && (
                        <Link
                          href="/admin/multimedia"
                          onClick={cerrarTodo}
                          className="block px-3.5 py-2 text-xs font-bold text-pink-400 hover:bg-slate-800 transition"
                        >
                          📡 Config. Vivo
                        </Link>
                      )}
                    </>
                  )}

                  {(esAdminAsociacion || esAdminGeneral) && (
                    <>
                      <hr className="my-1.5 border-slate-800" />
                      <p className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Administración Liga
                      </p>
                      <Link
                        href="/admin/finanzas"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-800 transition"
                      >
                        💳 Finanzas
                      </Link>
                      <Link
                        href="/admin/tribunal"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-800 transition"
                      >
                        ⚖ Tribunal de Disciplina
                      </Link>
                      <Link
                        href="/admin/torneos"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-800 transition"
                      >
                        🏅 Torneos
                      </Link>
                      <Link
                        href="/admin/usuarios"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-800 transition"
                      >
                        👥 Perfiles y Roles
                      </Link>
                      <Link
                        href="/admin/configuracion"
                        onClick={cerrarTodo}
                        className="block px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-800 transition"
                      >
                        ⚙️ Configuración
                      </Link>
                      <hr className="my-1.5 border-slate-800" />
                      <button
                        type="button"
                        onClick={() => {
                          descargarArchivoAuditoria();
                          cerrarTodo();
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-black uppercase text-amber-300 hover:bg-slate-800 transition"
                      >
                        📥 Descargar Bitácora
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {user ? (
            <button
              onClick={() => signOut(auth)}
              className="bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded-lg text-xs font-black uppercase transition whitespace-nowrap"
            >
              Salir
            </button>
          ) : (
            <Link
              href="/login"
              className="bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg text-xs font-black uppercase transition whitespace-nowrap"
            >
              Entrar
            </Link>
          )}
        </nav>
      </div>

      {/* Menú Desplegable Responsivo para Móvil y Tablet */}
      {menuAbierto && (
        <div className="xl:hidden bg-slate-950 border-t-2 border-slate-800 px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-black uppercase">
            <Link
              href="/"
              onClick={cerrarTodo}
              className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center"
            >
              🏠 Inicio
            </Link>
            <Link
              href="/tablas"
              onClick={cerrarTodo}
              className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center"
            >
              📊 Posiciones
            </Link>
            <Link
              href="/goleadores"
              onClick={cerrarTodo}
              className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center"
            >
              ⚽ Goleadores
            </Link>
            <Link
              href="/fixture"
              onClick={cerrarTodo}
              className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center"
            >
              📅 Fixture
            </Link>
            <Link
              href="/hazte-fan"
              onClick={cerrarTodo}
              className="bg-yellow-400 text-black p-3 rounded-xl border border-white text-center"
            >
              ⭐ Hazte Fan
            </Link>
            <Link
              href="/manual"
              onClick={cerrarTodo}
              className="bg-slate-900 text-cyan-300 p-3 rounded-xl border border-cyan-500/40 text-center"
            >
              📖 Manual App
            </Link>
            <Link
              href="/en-vivo"
              onClick={cerrarTodo}
              className="bg-red-600 text-white p-3 rounded-xl border border-white text-center"
            >
              🔴 En Vivo
            </Link>

            {(esDelegado || esAdminAsociacion || esAdminGeneral) && (
              <Link
                href="/dashboard/mi-club"
                onClick={cerrarTodo}
                className="bg-slate-900 text-yellow-400 p-3 rounded-xl border border-yellow-400/40 text-center"
              >
                🛡️ Mi Club
              </Link>
            )}

            {(esTurno || esArbitro || esAdminAsociacion || esAdminGeneral) && (
              <>
                <Link
                  href="/dashboard/planilla"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-yellow-400 p-3 rounded-xl border border-yellow-400/40 text-center"
                >
                  ⏱ Planilla
                </Link>
                <Link
                  href="/dashboard/liguilla"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-yellow-400 p-3 rounded-xl border border-yellow-400/40 text-center"
                >
                  🏆 Liguilla
                </Link>
              </>
            )}

            {(esMultimedia || esAdminAsociacion || esAdminGeneral) && (
              <Link
                href="/admin/multimedia"
                onClick={cerrarTodo}
                className="bg-slate-900 text-pink-400 p-3 rounded-xl border border-pink-500/40 text-center"
              >
                📡 Config. Vivo
              </Link>
            )}

            {(esAdminAsociacion || esAdminGeneral) && (
              <>
                <Link
                  href="/admin/finanzas"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-emerald-400 p-3 rounded-xl border border-emerald-500/40 text-center"
                >
                  💳 Finanzas
                </Link>
                <Link
                  href="/admin/tribunal"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-emerald-400 p-3 rounded-xl border border-emerald-500/40 text-center"
                >
                  ⚖ Tribunal
                </Link>
                <Link
                  href="/admin/torneos"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-emerald-400 p-3 rounded-xl border border-emerald-500/40 text-center"
                >
                  🏅 Torneos
                </Link>
                <Link
                  href="/admin/usuarios"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-emerald-400 p-3 rounded-xl border border-emerald-500/40 text-center"
                >
                  👥 Perfiles
                </Link>
                <Link
                  href="/admin/configuracion"
                  onClick={cerrarTodo}
                  className="bg-slate-900 text-emerald-400 p-3 rounded-xl border border-emerald-500/40 text-center"
                >
                  ⚙️ Config.
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    descargarArchivoAuditoria();
                    cerrarTodo();
                  }}
                  className="bg-slate-900 text-amber-300 p-3 rounded-xl border border-amber-400/40 text-center uppercase font-black"
                >
                  📥 Bitácora TXT
                </button>
              </>
            )}
          </div>

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            {user ? (
              <button
                onClick={() => {
                  signOut(auth);
                  cerrarTodo();
                }}
                className="w-full bg-red-600 text-white py-3 rounded-xl text-xs font-black uppercase"
              >
                Cerrar Sesión
              </button>
            ) : (
              <Link
                href="/login"
                onClick={cerrarTodo}
                className="w-full bg-blue-600 text-white py-3 rounded-xl text-xs font-black uppercase text-center"
              >
                Iniciar Sesión
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}