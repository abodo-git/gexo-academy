/**
 * The block renderer: the one place a stored block becomes something a reader sees.
 *
 * Three rules it keeps, all of them about not going quiet:
 * - a block the registry does not know is shown as a visible notice with its name,
 *   never skipped. A renderer that skips what it does not recognise turns a missing
 *   block into a lesson that quietly teaches less than it says.
 * - a block whose data does not match its own schema fails loudly, rather than
 *   degrading into a paragraph of raw JSON.
 * - `embed-sim` is checked against the same allowlist the linter uses, imported from
 *   the same module, so there is no second list to drift.
 */
import type { ReactNode } from 'react';
import { CompareView } from '@/components/lesson/compare-view';
import { HotspotView } from '@/components/lesson/hotspot-view';
import { QuizBlock } from '@/components/lesson/quiz-block';
import { isTrustedEmbedHost } from '@/config/embeds';
import { type Block, SHIPPED_BLOCKS } from '@/content/blocks/registry';
import { signedAssetUrl } from '@/modules/assets/signed-url';

export interface BlockLabels {
  readonly unknownBlock: string;
  readonly malformedBlock: string;
  readonly embedRefused: string;
  readonly imageMissing: string;
  readonly compareLabel: string;
  readonly compareMissing: string;
  readonly hotspotMissing: string;
  readonly hotspotSpots: string;
  readonly videoMissing: string;
  readonly quizCheck: string;
  readonly quizRight: string;
  readonly quizWrong: string;
  readonly quizChooseFirst: string;
}

function Notice({
  tone,
  title,
  detail,
}: {
  readonly tone: 'bad' | 'warn';
  readonly title: string;
  readonly detail: string;
}) {
  const color = tone === 'bad' ? 'var(--bad)' : 'var(--warn-ink)';
  return (
    <div
      role="alert"
      className="my-3 rounded-[var(--radius)] border border-dashed px-4 py-3"
      style={{ borderColor: color }}
    >
      <p className="m-0 text-[length:var(--fs-sm)] font-bold" style={{ color }}>
        {title}
      </p>
      <p className="m-0 mt-1 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">{detail}</p>
    </div>
  );
}

export function BlockView({
  block,
  labels,
  slug,
  index,
  assets,
}: {
  readonly block: Block;
  readonly labels: BlockLabels;
  /** Where the block lives, so a quiz can ask the server to mark it. */
  readonly slug?: string;
  readonly index?: number;
  /** The image keys this page proved exist, asked once by the page. A key that is not here is
   *  rendered as missing rather than guessed at. */
  readonly assets?: ReadonlySet<string>;
}): ReactNode {
  const name = (block as { type: string }).type;
  const schema = (
    SHIPPED_BLOCKS as Record<string, { safeParse: (value: unknown) => { success: boolean; data?: unknown } }>
  )[name];

  if (!schema) {
    return <Notice tone="bad" title={labels.unknownBlock} detail={name} />;
  }

  const parsed = schema.safeParse(block);
  if (!parsed.success || !parsed.data) {
    return <Notice tone="bad" title={labels.malformedBlock} detail={name} />;
  }

  const data = parsed.data as Block;
  switch (data.type) {
    case 'paragraph':
      return <p className="my-3 text-[length:var(--fs-base)] text-[var(--ink)]">{data.text}</p>;
    case 'heading':
      return data.level === 2 ? (
        <h2 className="mt-6 mb-2 text-[length:var(--fs-h2)]">{data.text}</h2>
      ) : (
        <h3 className="mt-5 mb-2 text-[length:var(--fs-h3)]">{data.text}</h3>
      );
    case 'list':
      return data.ordered ? (
        <ol className="my-3 flex list-decimal flex-col gap-2 ps-6 text-[var(--ink)]">
          {data.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul className="my-3 flex list-disc flex-col gap-2 ps-6 text-[var(--ink)]">
          {data.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case 'callout':
      return (
        <div className="my-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-3">
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink)]">{data.text}</p>
        </div>
      );
    case 'image':
      // A key with bytes behind it renders as an image; a key with nothing behind it says so,
      // because a lesson that quietly drops its picture teaches less than it claims.
      if (assets?.has(data.assetId)) {
        return (
          <figure className="my-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
            <img
              src={signedAssetUrl(data.assetId)}
              alt={data.alt}
              className="m-0 h-auto w-full rounded-[var(--radius-sm)]"
            />
            {data.caption ? (
              <figcaption className="mt-2 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
                {data.caption}
              </figcaption>
            ) : null}
          </figure>
        );
      }
      return (
        <figure className="my-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink)]">{data.alt}</p>
          <figcaption className="mt-1 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
            {labels.imageMissing}
            {data.caption ? ` — ${data.caption}` : ''}
          </figcaption>
        </figure>
      );
    case 'hotspot': {
      if (!assets?.has(data.assetId)) {
        return <Notice tone="warn" title={labels.hotspotMissing} detail={data.assetId} />;
      }
      return (
        <HotspotView
          src={signedAssetUrl(data.assetId)}
          alt={data.spots.map((spot) => spot.title).join('، ')}
          spots={data.spots}
          spotsLabel={labels.hotspotSpots}
        />
      );
    }
    case 'compare': {
      // Two stored keys, or the block says which one is missing: a slider over a broken image is a
      // comparison nobody can make.
      const missing = [data.beforeAssetId, data.afterAssetId].filter((key) => !assets?.has(key));
      if (missing.length > 0) {
        return <Notice tone="warn" title={labels.compareMissing} detail={missing.join(', ')} />;
      }
      return (
        <CompareView
          beforeSrc={signedAssetUrl(data.beforeAssetId)}
          afterSrc={signedAssetUrl(data.afterAssetId)}
          beforeLabel={data.beforeLabel}
          afterLabel={data.afterLabel}
          label={labels.compareLabel}
          {...(data.caption ? { caption: data.caption } : {})}
        />
      );
    }
    case 'video':
      return (
        <div className="my-4 rounded-[var(--radius)] border border-dashed border-[var(--line-strong)] px-4 py-3">
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
            {labels.videoMissing}: {data.provider}/{data.id}
          </p>
        </div>
      );
    case 'code':
      return (
        <pre
          dir="ltr"
          className="my-4 overflow-x-auto rounded-[var(--radius)] bg-[var(--surface-alt)] p-4 text-[length:var(--fs-sm)]"
        >
          <code>{data.code}</code>
        </pre>
      );
    case 'table':
      return (
        <div className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-[length:var(--fs-sm)]">
            <thead>
              <tr>
                {data.headers.map((header, index) => (
                  <th key={index} className="border-b border-[var(--line-strong)] p-2 text-start">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="border-b border-[var(--line)] p-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'now':
      return (
        <div className="my-4 rounded-[var(--radius)] border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3">
          <p className="m-0 text-[length:var(--fs-base)] font-bold text-[var(--ink)]">{data.action}</p>
        </div>
      );
    case 'quiz-inline':
      // The options and the question, and nothing else: the key stays on the server until the
      // learner submits. A quiz rendered without its place cannot be marked, so it says so.
      if (slug === undefined || index === undefined) {
        return <Notice tone="warn" title={name} detail={labels.malformedBlock} />;
      }
      return (
        <QuizBlock
          slug={slug}
          index={index}
          question={data.question}
          options={data.options}
          labels={{
            check: labels.quizCheck,
            right: labels.quizRight,
            wrong: labels.quizWrong,
            chooseFirst: labels.quizChooseFirst,
          }}
        />
      );
    case 'flashcards':
      return (
        <div className="my-4 flex flex-col gap-2">
          {data.cards.map((card, index) => (
            <details
              key={index}
              className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-3"
            >
              <summary className="cursor-pointer font-bold text-[var(--ink)]">{card.front}</summary>
              <p className="m-0 mt-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{card.back}</p>
            </details>
          ))}
        </div>
      );
    case 'match':
      return (
        <ul className="my-4 flex list-none flex-col gap-1.5 p-0">
          {data.pairs.map((pair, index) => (
            <li key={index} className="grid grid-cols-2 gap-3 text-[length:var(--fs-sm)]">
              <span className="text-[var(--ink)]">{pair.left}</span>
              <span className="text-[var(--ink-muted)]">{pair.right}</span>
            </li>
          ))}
        </ul>
      );
    case 'order':
      return (
        <ol className="my-4 flex list-decimal flex-col gap-2 ps-6 text-[var(--ink)]">
          {data.correctOrder.map((position) => (
            <li key={position}>{data.items[position]}</li>
          ))}
        </ol>
      );
    case 'reveal':
      return (
        <details className="my-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-3">
          <summary className="cursor-pointer font-bold text-[var(--ink)]">{data.label}</summary>
          <div className="mt-2">
            {data.blocks.map((nested, index) => (
              <BlockView key={index} block={nested as Block} labels={labels} />
            ))}
          </div>
        </details>
      );
    case 'checklist':
      return (
        <ul className="my-3 flex list-none flex-col gap-2 p-0">
          {data.items.map((item, index) => (
            <li key={index} className="flex items-start gap-2 text-[length:var(--fs-sm)] text-[var(--ink)]">
              <input type="checkbox" disabled aria-label={item} className="mt-1" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      );
    case 'embed-sim':
      return isTrustedEmbedHost(data.src) ? (
        <iframe
          src={data.src}
          title={data.src}
          className="my-4 w-full rounded-[var(--radius)] border border-[var(--line)]"
          style={{ blockSize: data.height ?? 400 }}
          // No `allow-same-origin`: the frame runs scripts, and same-origin would let those scripts read the
          // page around it. `09` names the pair as the thing not to do.
          sandbox="allow-scripts"
          loading="lazy"
        />
      ) : (
        <Notice tone="bad" title={labels.embedRefused} detail={data.src} />
      );
    default:
      return <Notice tone="bad" title={labels.unknownBlock} detail={name} />;
  }
}

export function BlockList({
  blocks,
  labels,
  slug,
  assets,
}: {
  readonly blocks: readonly Block[];
  readonly labels: BlockLabels;
  readonly slug?: string;
  readonly assets?: ReadonlySet<string>;
}) {
  // The index counts quizzes, not blocks: the server finds the quiz by its position among the
  // quizzes of the version, which is the same order this list renders them in.
  let quizAt = 0;
  return (
    <>
      {blocks.map((block, index) => {
        const isQuiz = (block as { type: string }).type === 'quiz-inline';
        const quizIndex = isQuiz ? quizAt++ : undefined;
        return (
          <BlockView
            key={index}
            block={block}
            labels={labels}
            slug={slug}
            index={quizIndex}
            assets={assets}
          />
        );
      })}
    </>
  );
}
