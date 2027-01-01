import { NextResponse } from 'next/server'
import { API_NOT_FOUND } from '@/lib/openapi'

/**
 * Anything under /api that is no route (Etap 19 A): a 404 as JSON, in the API's own shape, in place of the site's
 * 42 KB HTML page. Every real route is more specific and wins. The path asked is not repeated.
 */
const notFound = () => NextResponse.json(API_NOT_FOUND, { status: 404, headers: { 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' } })

export const GET = notFound
export const POST = notFound
export const PUT = notFound
export const PATCH = notFound
export const DELETE = notFound
