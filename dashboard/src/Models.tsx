import { api } from "./api";
import { francs, seconds } from "./format";
import { perThousand, type Benchmark, type BenchmarkEntry } from "./benchmark";
import { Leaderboard } from "./Leaderboard";
import { scoreModels } from "./modelScores";
import { LoopCompare } from "./LoopCompare";
import { useLoad } from "./useLoad";
import type { Workload } from "./workload";
import { Loading } from "./motion/Loading";

const onOwnPc = (e: BenchmarkEntry) => e.serving?.lab === "local";

const fastestOf = (entries: BenchmarkEntry[]) =>
  entries
    .filter((e) => e.time_p50_sec !== null)
    .sort((a, b) => (a.time_p50_sec ?? 0) - (b.time_p50_sec ?? 0))
    .at(0);

const worthMostOf = (entries: BenchmarkEntry[]) =>
  [...entries].sort((a, b) => b.net_chf - a.net_chf).at(0);

const cheapestOf = (entries: BenchmarkEntry[]) =>
  entries
    .filter((e) => e.cost_chf !== null)
    .sort((a, b) => (a.cost_chf ?? 0) - (b.cost_chf ?? 0))
    .at(0);

/** What a reader asks of a model once Evaluation has said which decides best:
 * what it costs to run, how long a ticket takes, and where the data goes. */
function Lede({
  entries,
  workload,
  limit,
}: Readonly<{ entries: BenchmarkEntry[]; workload: Workload; limit: number }>) {
  const fastest = fastestOf(entries);
  const cheapest = cheapestOf(entries);
  if (!fastest || !cheapest) {
    return (
      <p className="notice">
        No model has a development run yet. Run{" "}
        <code>uv run -m evals --set dev --model gpt-6-luna</code> to make one.
      </p>
    );
  }
  const best = worthMostOf(entries);
  if (workload === "queue" && best) {
    return (
      <section className="how-goal" aria-labelledby="pick">
        <h2 id="pick">
          {best.model === fastest.model
            ? `On desk tickets ${best.label} is both worth the most, ${francs(best.net_chf)} a ticket net, and the fastest, at ${seconds(fastest.time_p50_sec)}.`
            : `On desk tickets ${best.label} is worth the most, ${francs(best.net_chf)} a ticket net, and ${fastest.label} answers fastest, at ${seconds(fastest.time_p50_sec)}.`}
        </h2>
        <p>
          The Queue runs overnight on the owner&apos;s own PC, where a model has
          no token bill, so this page weighs what a ticket is worth against how
          long it takes. How each decides is in Evaluation.
        </p>
      </section>
    );
  }
  const own = onOwnPc(cheapest)
    ? ", with no token bill, on the owner's own PC"
    : "";
  const price = `${perThousand(cheapest.cost_chf)} per 1'000 tickets${own}`;
  return (
    <section className="how-goal" aria-labelledby="pick">
      <h2 id="pick">
        {fastest.model === cheapest.model
          ? `On desk tickets ${fastest.label} is both the fastest, at ${seconds(fastest.time_p50_sec)} a ticket, and the cheapest, at ${price}.`
          : `On desk tickets ${fastest.label} answers fastest, at ${seconds(fastest.time_p50_sec)} a ticket, and ${cheapest.label} costs least, at ${price}.`}
      </h2>
      <p>
        Which model decides best, and what that is worth, is in Evaluation. This
        page is what each one costs to run, how long a ticket takes, and who
        serves it from where.
        {workload === "assistant" &&
          ` The Assistant answers while the employee waits, so a model has to answer 9 in 10 tickets within ${seconds(limit)}.`}
      </p>
    </section>
  );
}

/** Foundry's leaderboard on this workload's runs, and what it rests on. */
function Board({
  data,
  workload,
}: Readonly<{ data: Benchmark; workload: Workload }>) {
  const queue = workload === "queue";
  const rows = scoreModels(queue ? data.sets : data.assistant.sets);
  const local = rows.find((r) => r.lab === "local");
  return (
    <>
      <Leaderboard rows={rows} />
      <p className="caption">
        Limits: each model ran once, so its times are from one day, on this
        machine and at the provider&apos;s load that day.{" "}
        {queue
          ? "Ollama can't force the decision form, nor can Qwen 3.7 Flash's only provider, so those models are only offered it, and an answer without it counts as invalid."
          : "A model served from the US is shown for comparison, but the rule can't pick it: prompts stay in Switzerland, the EU or on our own hardware."}{" "}
        A model with only a sample run is marked as one.
        {local && (
          <>
            {" "}
            {local.label} runs on the owner&apos;s own PC through Ollama, so no
            prompt leaves it and there&apos;s no per-token bill; the PC and its
            power aren&apos;t counted, and its times are that one
            machine&apos;s.
          </>
        )}
      </p>
    </>
  );
}

/** What each model costs to run, how fast it answers and where it runs, for
 * one workload. Which decides best is Evaluation's question. */
export function Models({ workload }: Readonly<{ workload: Workload }>) {
  const { data, error } = useLoad(api.benchmark);
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading the models" />;
  const queue = workload === "queue";
  return (
    <div className="how models">
      <Lede
        entries={(queue ? data.sets : data.assistant.sets).dev.entries}
        workload={workload}
        limit={data.assistant.p90_limit_sec}
      />
      <Board key={workload} data={data} workload={workload} />
      {queue && <LoopCompare view={data.loop} />}
    </div>
  );
}
