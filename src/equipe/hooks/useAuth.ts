import { useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@shared/supabaseClient'

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [atual, setAtual] = useState<User | null>(null)
  const userId = session?.user.id

  // A sessão guardada no aparelho traz o nome e a cor de quando a pessoa entrou.
  // Busca os dados no servidor, para uma troca de cor aparecer sem novo login.
  useEffect(() => {
    if (!userId) return
    const buscar = () => {
      if (document.hidden) return
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) setAtual(data.user)
      })
    }
    buscar()
    const timer = setInterval(buscar, 60000)
    document.addEventListener('visibilitychange', buscar)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', buscar)
    }
  }, [userId])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  return { session, user: atual && atual.id === userId ? atual : (session?.user ?? null), loading, signIn, signOut }
}
