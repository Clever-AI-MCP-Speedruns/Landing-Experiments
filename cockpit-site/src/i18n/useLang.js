import { useContext } from 'react'
import { LangCtx } from './context.js'

export const useLang = () => useContext(LangCtx)
