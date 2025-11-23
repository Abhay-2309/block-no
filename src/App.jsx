import React, { useState } from "react";
import { useParams, HashRouter as Router, Routes, Route, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ethers } from "ethers";
import CONTRACT_ABI from "./abi/credentialABI.json";

// ---------- CONFIG ----------
const POLYGON_RPC = import.meta.env.VITE_POLYGON_RPC || "https://polygon-rpc.com";
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "0x710ea2b142bF87FD6330d0880F93d23C496d4E48";

// ---------- Utility ----------
function safeBigNumberToString(bn) {
  try {
    if (bn == null) return null;
    if (typeof bn === "string") return bn;
    if (bn.toString) return bn.toString();
    return String(bn);
  } catch (e) {
    return String(bn);
  }
}

// ---------- Reusable hook ----------
export function useCredentialFromBlock(blockHash) {
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);

  React.useEffect(() => {
    if (!blockHash) return;

    let mounted = true;
    setLoading(true);
    setError(null);
    setResult(null);

    async function fetchCredential() {
      try {
        const provider = new ethers.JsonRpcProvider(POLYGON_RPC);
        const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);

        const block = await provider.getBlock(blockHash);
        if (!block) throw new Error("Block not found");

        const iface = new ethers.Interface(CONTRACT_ABI);
        let credentialId = null;

        for (const txHash of block.transactions) {
          const receipt = await provider.getTransactionReceipt(txHash);
          for (const log of receipt.logs) {
            try {
              const parsed = iface.parseLog(log);
              if (parsed.name === "CredentialIssued") {
                credentialId = parsed.args.id.toString();
                break;
              }
            } catch (e) {}
          }
          if (credentialId) break;
        }

        if (!credentialId) throw new Error("No CredentialIssued event found in this block");

        const cred = await contract.getCredential(credentialId);
        if (!mounted) return;

        setResult({
          id: safeBigNumberToString(cred.id),
          ipfsHash: cred.ipfsHash,
          student: cred.student,
          issuer: cred.issuer,
          issueDate: cred.issueDate ? new Date(Number(cred.issueDate) * 1000).toISOString() : null,
          revoked: cred.revoked ?? false
        });
      } catch (err) {
        if (!mounted) return;
        setError(err.message || String(err));
      } finally {
        if (!mounted) return;
        setLoading(false);
      }
    }

    fetchCredential();
    return () => { mounted = false; };
  }, [blockHash]);

  return { result, loading, error };
}

function KeyValue({ k, v }) {
  return (
    <div className="border-b pb-3">
      <div className="text-sm text-gray-500">{k}</div>
      <div className="break-words whitespace-pre-wrap text-gray-900 font-mono">{String(v)}</div>
    </div>
  );
}

function HomePage() {
  const [hash, setHash] = useState("");
  const navigate = useNavigate();
  const handleSubmit = (e) => { e.preventDefault(); if (hash.trim()) navigate(`/block/${hash}`); };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-xl">
        <h1 className="text-2xl font-bold text-gray-800 mb-4 text-center">Polygon Credential Extractor</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-gray-700 text-sm">Enter Block Hash</label>
            <input type="text" className="w-full p-3 mt-2 rounded-lg bg-gray-50 text-gray-900 focus:outline-none border" value={hash} onChange={(e)=>setHash(e.target.value)} placeholder="Enter real block hash" />
          </div>
          <button type="submit" className="w-full p-3 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg">Find Credential</button>
        </form>
      </motion.div>
    </div>
  );
}

function BlockInfoPage({ blockHash }) {
  const { result, loading, error } = useCredentialFromBlock(blockHash);
  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white p-6 rounded-xl shadow">
          <h1 className="text-xl font-semibold mb-4">Credential Extractor</h1>
          <div className="space-y-4">
            <KeyValue k="Searched Block" v={blockHash} />
            {loading && <div className="text-sm text-gray-600">Searching block and parsing events...</div>}
            {error && <div className="text-sm text-red-600">{error}</div>}
            {result && (
              <div className="mt-4 bg-gray-50 p-4 rounded-md border">
                <h2 className="font-medium mb-2">Credential Details</h2>
                <KeyValue k="ID" v={result.id} />
                <KeyValue k="IPFS hash / URL" v={result.ipfsHash} />
                <KeyValue k="Student" v={result.student} />
                <KeyValue k="Issuer" v={result.issuer} />
                <KeyValue k="Issue Date (UTC)" v={result.issueDate} />
                <KeyValue k="Revoked" v={String(result.revoked)} />
                <div className="mt-4">
                  <a className="text-sm text-blue-600 underline break-words" href={result.ipfsHash} target="_blank" rel="noreferrer">Open linked content</a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function BlockPageWrapper() { const { hash } = useParams(); return <BlockInfoPage blockHash={hash} />; }
export default function App() { return <Router><Routes><Route path="/" element={<HomePage />} /><Route path="/block/:hash" element={<BlockPageWrapper />} /></Routes></Router>; }
