package mx.controla.convau.fotos

import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences

/**
 * layoutlib trae un SharedPreferences a medias (getAll() da null, y
 * PrefsNativas lo recorre). Este guarda en memoria, como el del teléfono
 * recién instalado, con lo mínimo que tendría un gestor con sesión.
 */
class PrefsEnMemoria : SharedPreferences {
    private val m = HashMap<String, Any?>()
    override fun getAll(): MutableMap<String, *> = HashMap(m)
    override fun getString(k: String?, d: String?) = m[k] as? String ?: d
    @Suppress("UNCHECKED_CAST")
    override fun getStringSet(k: String?, d: MutableSet<String>?) = m[k] as? MutableSet<String> ?: d
    override fun getInt(k: String?, d: Int) = m[k] as? Int ?: d
    override fun getLong(k: String?, d: Long) = m[k] as? Long ?: d
    override fun getFloat(k: String?, d: Float) = m[k] as? Float ?: d
    override fun getBoolean(k: String?, d: Boolean) = m[k] as? Boolean ?: d
    override fun contains(k: String?) = m.containsKey(k)
    override fun registerOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener?) {}
    override fun unregisterOnSharedPreferenceChangeListener(l: SharedPreferences.OnSharedPreferenceChangeListener?) {}
    override fun edit(): SharedPreferences.Editor = object : SharedPreferences.Editor {
        val cambios = HashMap<String, Any?>(); var limpiar = false
        override fun putString(k: String?, v: String?) = apply { cambios[k!!] = v }
        override fun putStringSet(k: String?, v: MutableSet<String>?) = apply { cambios[k!!] = v }
        override fun putInt(k: String?, v: Int) = apply { cambios[k!!] = v }
        override fun putLong(k: String?, v: Long) = apply { cambios[k!!] = v }
        override fun putFloat(k: String?, v: Float) = apply { cambios[k!!] = v }
        override fun putBoolean(k: String?, v: Boolean) = apply { cambios[k!!] = v }
        override fun remove(k: String?) = apply { cambios[k!!] = null }
        override fun clear() = apply { limpiar = true }
        override fun commit(): Boolean { apply(); return true }
        override fun apply() {
            if (limpiar) m.clear()
            for ((k, v) in cambios) if (v == null) m.remove(k) else m[k] = v
        }
    }

    companion object {
        private val archivos = HashMap<String, PrefsEnMemoria>()
        fun contexto(base: Context): Context = object : ContextWrapper(base) {
            override fun getApplicationContext(): Context = this
            override fun getSharedPreferences(name: String?, mode: Int): SharedPreferences =
                archivos.getOrPut(name ?: "") { PrefsEnMemoria() }
        }
        fun limpiar() = archivos.clear()
    }
}
