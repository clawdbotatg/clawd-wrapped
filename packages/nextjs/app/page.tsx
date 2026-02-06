"use client";

import { useState, useEffect } from "react";
import type { NextPage } from "next";
import { formatUnits, parseUnits } from "viem";
import { useAccount } from "wagmi";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";

const CLAWD_TOKEN = "0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07";
const WCLAWD_ADDRESS = "0xFd2e32B82Af54CB89a4D30b23966E38bDe8e5A9E";

const formatClawd = (v: bigint | undefined): string => {
  if (!v) return "0";
  const n = parseFloat(formatUnits(v, 18));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
};

const Home: NextPage = () => {
  const { address } = useAccount();
  const [tab, setTab] = useState<"wrap" | "unwrap">("wrap");
  const [amount, setAmount] = useState("");
  const [isWrapping, setIsWrapping] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [clawdPrice, setClawdPrice] = useState(0);

  const { data: totalWrapped } = useScaffoldReadContract({ contractName: "WCLAWD", functionName: "totalWrapped" });
  const { data: totalBurned } = useScaffoldReadContract({ contractName: "WCLAWD", functionName: "totalBurned" });
  const { data: burnBps } = useScaffoldReadContract({ contractName: "WCLAWD", functionName: "unwrapBurnBps" });
  const { data: clawdBal } = useScaffoldReadContract({ contractName: "CLAWD", functionName: "balanceOf", args: [address] });
  const { data: wclawdBal } = useScaffoldReadContract({ contractName: "WCLAWD", functionName: "balanceOf", args: [address] });
  const { data: allowance } = useScaffoldReadContract({ contractName: "CLAWD", functionName: "allowance", args: [address, WCLAWD_ADDRESS] });

  const { writeContractAsync: writeW } = useScaffoldWriteContract("WCLAWD");
  const { writeContractAsync: writeClawd } = useScaffoldWriteContract("CLAWD");

  useEffect(() => {
    const f = async () => {
      try {
        const r = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${CLAWD_TOKEN}`);
        const d = await r.json();
        if (d.pairs?.[0]) setClawdPrice(parseFloat(d.pairs[0].priceUsd || "0"));
      } catch {}
    };
    f();
    const i = setInterval(f, 60000);
    return () => clearInterval(i);
  }, []);

  const amtBigInt = amount ? parseUnits(amount, 18) : 0n;
  const needsApproval = tab === "wrap" && amtBigInt > 0n && (!allowance || allowance < amtBigInt);
  const burnPct = Number(burnBps || 100) / 100;

  const handleApprove = async () => {
    setIsApproving(true);
    try { await writeClawd({ functionName: "approve", args: [WCLAWD_ADDRESS, amtBigInt * 100n] }); }
    catch (e) { console.error(e); } finally { setIsApproving(false); }
  };

  const handleAction = async () => {
    if (!amount) return;
    setIsWrapping(true);
    try {
      if (tab === "wrap") await writeW({ functionName: "wrap", args: [amtBigInt] });
      else await writeW({ functionName: "unwrap", args: [amtBigInt] });
      setAmount("");
    } catch (e) { console.error(e); } finally { setIsWrapping(false); }
  };

  return (
    <div className="flex flex-col items-center grow pt-6 px-4 pb-12">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <h1 className="text-5xl mb-4">🎁</h1>
          <h2 className="text-3xl font-bold mb-2">Wrapped CLAWD</h2>
          <p className="opacity-60">Wrap 1:1. Unwrap burns {burnPct}%.</p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold text-primary">{formatClawd(totalWrapped)}</p>
            <p className="text-xs opacity-60">Total Wrapped</p>
          </div>
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold text-error">{formatClawd(totalBurned)}</p>
            <p className="text-xs opacity-60">Burned 🔥</p>
          </div>
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold">{burnPct}%</p>
            <p className="text-xs opacity-60">Unwrap Fee</p>
          </div>
        </div>

        <div className="bg-base-200 rounded-2xl p-6">
          <div className="tabs tabs-boxed mb-4">
            <a className={`tab ${tab === "wrap" ? "tab-active" : ""}`} onClick={() => setTab("wrap")}>Wrap</a>
            <a className={`tab ${tab === "unwrap" ? "tab-active" : ""}`} onClick={() => setTab("unwrap")}>Unwrap</a>
          </div>

          {address ? (
            <>
              <div className="mb-3">
                <input className="input input-bordered w-full" type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder={tab === "wrap" ? "CLAWD amount" : "wCLAWD amount"} />
                <div className="flex justify-between text-xs opacity-40 mt-1">
                  <span>{tab === "wrap" ? "CLAWD" : "wCLAWD"}: {formatClawd(tab === "wrap" ? clawdBal : wclawdBal)}</span>
                  {tab === "unwrap" && amtBigInt > 0n && (
                    <span>You receive: {formatClawd(amtBigInt - amtBigInt * BigInt(burnBps || 100) / 10000n)} CLAWD</span>
                  )}
                </div>
              </div>

              {needsApproval ? (
                <button className="btn btn-primary w-full" disabled={isApproving} onClick={handleApprove}>
                  {isApproving ? "Approving..." : "Approve CLAWD"}
                </button>
              ) : (
                <button className="btn btn-primary w-full btn-lg" disabled={isWrapping || !amount || amtBigInt === 0n} onClick={handleAction}>
                  {isWrapping ? "Processing..." : tab === "wrap" ? "Wrap → wCLAWD" : "Unwrap → CLAWD"}
                </button>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3 text-center text-sm">
                <div><p className="font-bold">{formatClawd(clawdBal)}</p><p className="text-xs opacity-60">CLAWD</p></div>
                <div><p className="font-bold">{formatClawd(wclawdBal)}</p><p className="text-xs opacity-60">wCLAWD</p></div>
              </div>
            </>
          ) : (
            <p className="text-center opacity-60">Connect wallet</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
