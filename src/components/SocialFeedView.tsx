import React, { useMemo, useState } from 'react';
import { Flame, Heart, MessageCircle } from 'lucide-react';
import { getPlayerTeam } from '../engine/careerEngine';
import { CareerState, SocialRole } from '../types/game';

interface SocialFeedViewProps {
  state: CareerState;
  onStartRace: () => void;
}

const ROLE_BADGE: Record<SocialRole, string> = {
  Torcedor: 'bg-white/10 text-slate-200',
  Jornalista: 'bg-sky-500/15 text-sky-300',
  Equipe: 'bg-emerald-500/15 text-emerald-300',
  Rival: 'bg-red-500/15 text-red-300',
};

export const SocialFeedView: React.FC<SocialFeedViewProps> = ({ state, onStartRace }) => {
  const team = getPlayerTeam(state);
  const [roleFilter, setRoleFilter] = useState<'TODOS' | SocialRole>('TODOS');
  const posts = state.socialFeed ?? [];

  const filtered = useMemo(() => {
    if (roleFilter === 'TODOS') return posts;
    return posts.filter((p) => p.role === roleFilter);
  }, [posts, roleFilter]);

  const pop = state.player.stats.popularidade ?? 30;

  return (
    <div className="max-w-[920px] mx-auto px-3 sm:px-6 pb-6 space-y-4">
      <div className="apex-hero-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
            Redes do Paddock
          </span>
          <h2 className="font-display text-3xl font-extrabold text-white mt-0.5">
            Feed Social
          </h2>
          <p className="text-sm text-slate-300 mt-0.5">
            Popularidade atual: <strong className="font-mono-num text-white">{pop}/100</strong> · {posts.length} publicações recentes
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['TODOS', 'Torcedor', 'Jornalista', 'Equipe', 'Rival'] as const).map((r) => {
            const active = roleFilter === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer transition-colors ${
                  active ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-300 border border-white/10'
                }`}
              >
                {r === 'TODOS' ? 'Todos' : r === 'Jornalista' ? 'Imprensa' : `${r === 'Torcedor' ? 'Torcedores' : r}`}
              </button>
            );
          })}
        </div>
      </div>

      <div className="apex-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-5 text-center flex flex-col items-center gap-3">
            <MessageCircle className="w-8 h-8 text-slate-400" />
            <p className="text-sm text-slate-300">
              {posts.length === 0
                ? 'As redes sociais ainda estão quietas. Complete sua próxima corrida para acompanhar a repercussão!'
                : 'Nenhuma publicação encontrada para este filtro.'}
            </p>
            {posts.length === 0 ? (
              <button
                type="button"
                onClick={onStartRace}
                className="min-h-[44px] px-5 rounded-lg text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
                style={{ backgroundColor: team.primaryColor }}
              >
                Correr fim de semana
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRoleFilter('TODOS')}
                className="min-h-[44px] px-5 rounded-lg bg-white/10 text-sm font-semibold text-white active:scale-[0.97] cursor-pointer"
              >
                Ver todas
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08]">
            {filtered.map((post) => (
              <article key={post.id} className="p-4 sm:p-5 flex items-start gap-3.5">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-extrabold text-white shrink-0 border border-white/15"
                  style={{ backgroundColor: post.avatarColor }}
                  aria-hidden="true"
                >
                  {post.initials}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-bold text-white">{post.authorName}</span>
                    <span className="text-xs text-slate-400">{post.handle}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${ROLE_BADGE[post.role]}`}>
                      {post.role}
                    </span>
                    {post.provocative && (
                      <span className="text-xs font-semibold text-amber-300 flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5" />
                        Provocação
                      </span>
                    )}
                    <span className="text-xs text-slate-400 ml-auto">{post.timeLabel}</span>
                  </div>

                  <p className="text-sm sm:text-base text-slate-100 mt-1.5 leading-relaxed">
                    {post.text}
                  </p>

                  <div className="flex items-center justify-between gap-3 mt-2.5 text-xs text-slate-400">
                    <div className="flex items-center gap-1.5 font-mono-num">
                      <Heart className="w-3.5 h-3.5 text-rose-400" />
                      <span>{post.likes.toLocaleString('pt-BR')}</span>
                    </div>
                    <span className="truncate">
                      {post.gpName} · {post.year} (Etapa {post.round})
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
