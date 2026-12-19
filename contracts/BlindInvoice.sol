// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, eaddress, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// BlindInvoice — sealed-bid invoice financing on Zama FHE (BSC testnet).
/// SME lists a receivable with an encrypted reserve (minimum advance).
/// Funders submit encrypted advance bids. The contract homomorphically
/// tracks the best bid that clears the reserve; losing bids, the reserve,
/// and the invoice value are never decrypted. Only the SME may decrypt
/// the winning advance; the winning funder is revealed at close.
contract BlindInvoice is ZamaBscConfig {
    struct Invoice {
        address sme;
        bytes32 invoiceHash; // hash of off-chain invoice document
        euint64 reserve;     // encrypted minimum advance (micro-USDT)
        euint64 bestBid;     // encrypted best advance so far
        eaddress bestFunder; // encrypted current leader
        uint8 bidCount;
        uint64 deadline;
        bool closed;
        bool hasWinner;      // public: only existence, never amounts
    }

    uint8 public constant MAX_BIDS = 8;
    Invoice[] public invoices;

    event InvoiceListed(uint256 indexed id, address indexed sme, uint64 deadline);
    event BidSubmitted(uint256 indexed id, uint8 bidCount);
    event InvoiceClosed(uint256 indexed id, bool hasWinner);

    function listInvoice(
        bytes32 invoiceHash,
        externalEuint64 encryptedReserve,
        bytes calldata inputProof,
        uint64 biddingSeconds
    ) external returns (uint256 id) {
        euint64 reserve = FHE.fromExternal(encryptedReserve, inputProof);
        id = invoices.length;
        Invoice storage inv = invoices.push();
        inv.sme = msg.sender;
        inv.invoiceHash = invoiceHash;
        inv.reserve = reserve;
        inv.bestBid = FHE.asEuint64(0);
        inv.deadline = uint64(block.timestamp) + biddingSeconds;
        FHE.allowThis(reserve);
        FHE.allowThis(inv.bestBid);
        emit InvoiceListed(id, msg.sender, inv.deadline);
    }

    function submitBid(
        uint256 id,
        externalEuint64 encryptedAdvance,
        bytes calldata inputProof
    ) external {
        Invoice storage inv = invoices[id];
        require(!inv.closed && block.timestamp < inv.deadline, "bidding closed");
        require(msg.sender != inv.sme, "sme cannot bid");
        require(inv.bidCount < MAX_BIDS, "bid cap");

        euint64 bid = FHE.fromExternal(encryptedAdvance, inputProof);
        // Wins iff bid >= reserve AND bid > current best. Branchless:
        // observers cannot tell whether a bid cleared the reserve.
        ebool clears = FHE.ge(bid, inv.reserve);
        ebool beats = FHE.gt(bid, inv.bestBid);
        ebool wins = FHE.and(clears, beats);
        inv.bestBid = FHE.select(wins, bid, inv.bestBid);
        inv.bestFunder = FHE.select(wins, FHE.asEaddress(msg.sender), inv.bestFunder);
        inv.bidCount += 1;
        FHE.allowThis(inv.bestBid);
        FHE.allowThis(inv.bestFunder);
        emit BidSubmitted(id, inv.bidCount);
    }

    function close(uint256 id) external {
        Invoice storage inv = invoices[id];
        require(!inv.closed, "already closed");
        require(block.timestamp >= inv.deadline || msg.sender == inv.sme, "too early");
        inv.closed = true;
        // Only the SME may decrypt the winning advance and funder.
        FHE.allow(inv.bestBid, inv.sme);
        FHE.allow(inv.bestFunder, inv.sme);
        emit InvoiceClosed(id, inv.bidCount > 0);
    }

    function invoiceCount() external view returns (uint256) {
        return invoices.length;
    }
}
