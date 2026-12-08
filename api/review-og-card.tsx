import React from 'react';
import { ImageResponse } from '@vercel/og';
import { fetchReviewServerMeta } from './_lib/review-data.js';

export const config = {
  runtime: 'edge',
};

function resolveAccent(highlightColor: string | null): string {
  if (!highlightColor) return '#C88A4B';
  return /^#[0-9a-f]{6}$/i.test(highlightColor.trim())
    ? highlightColor.trim()
    : '#C88A4B';
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const reviewParam = url.searchParams.get('review') ?? '';
  const server = reviewParam
    ? await fetchReviewServerMeta(reviewParam).catch(() => null)
    : null;

  if (!server) {
    return Response.redirect(`${url.origin}/og-preview.png`, 302);
  }

  const accent = resolveAccent(server.highlight_color);
  const initial = (server.name || 'B').trim().slice(0, 2).toUpperCase();
  const ratingLabel =
    server.rating_count > 0 && server.avg_rating !== null
      ? `${server.avg_rating} / 5 (${server.rating_count} รีวิว)`
      : 'ยังไม่มีรีวิว';
  const memberLabel =
    server.member_count && server.member_count > 0
      ? `${server.member_count.toLocaleString('en-US')} สมาชิก`
      : 'Bear Café Community';
  const rawDesc = (server.description || 'ชุมชนบน Bear Café Discovery')
    .replace(/\s+/g, ' ')
    .trim();
  const shortDesc =
    rawDesc.length > 110 ? `${rawDesc.slice(0, 107)}...` : rawDesc;

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background:
            'linear-gradient(135deg, #181412 0%, #241D19 55%, #1A1411 100%)',
          color: '#FAF6F0',
          fontFamily: 'sans-serif',
          position: 'relative',
        }}
      >
        {/* Top accent bar */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '8px',
            backgroundColor: accent,
          }}
        />

        {/* Header: Icon + Name + Badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '28px' }}>
          {server.icon_url ? (
            <img
              src={server.icon_url}
              width={116}
              height={116}
              style={{
                borderRadius: '28px',
                objectFit: 'cover',
                border: `3px solid ${accent}`,
              }}
            />
          ) : (
            <div
              style={{
                width: '116px',
                height: '116px',
                borderRadius: '28px',
                backgroundColor: '#2D2420',
                border: `3px solid ${accent}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '42px',
                fontWeight: 800,
                color: accent,
              }}
            >
              {initial}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              flex: 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                style={{
                  fontSize: '48px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  lineHeight: 1.15,
                }}
              >
                {server.name}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {server.is_verified && (
                <div
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    border: '1px solid rgba(96, 165, 250, 0.5)',
                    color: '#93C5FD',
                    fontSize: '20px',
                    fontWeight: 700,
                  }}
                >
                  Verified
                </div>
              )}
              {server.is_partner && (
                <div
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(168, 85, 247, 0.2)',
                    border: '1px solid rgba(192, 132, 252, 0.5)',
                    color: '#D8B4FE',
                    fontSize: '20px',
                    fontWeight: 700,
                  }}
                >
                  Partner
                </div>
              )}
              <div
                style={{
                  fontSize: '22px',
                  color: '#D6C7B8',
                  fontWeight: 600,
                }}
              >
                {memberLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Middle: Description */}
        <div
          style={{
            fontSize: '28px',
            lineHeight: 1.45,
            color: '#E5DDD5',
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid rgba(234, 216, 200, 0.14)',
            borderRadius: '24px',
            padding: '28px 32px',
          }}
        >
          {shortDesc}
        </div>

        {/* Footer: Rating + Bear Café Branding */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '12px 22px',
              borderRadius: '18px',
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#FBBF24',
              fontSize: '26px',
              fontWeight: 700,
            }}
          >
            <span>★</span>
            <span>{ratingLabel}</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '24px',
              fontWeight: 700,
              color: '#C8A98A',
            }}
          >
            <span>Bear Café Discovery</span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    }
  );
}
